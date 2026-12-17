<?php

namespace App\Services;

use Illuminate\Contracts\Database\Query\Builder;
use Illuminate\Database\Connection;
use Pdo\Sqlite;

/**
 * Recherche des listes, sans tenir compte des majuscules ni des accents :
 * « thies » trouve « Thiès », « PARADIS » trouve « Petit Paradis ».
 *
 * PostgreSQL compare `like` à la lettre près. La colonne est donc passée en
 * minuscules puis dépouillée de ses accents par `translate()` — fonction
 * native, aucune extension à installer — et comparée au terme plié de la même
 * façon côté PHP.
 */
final class Recherche
{
    private const ACCENTS = 'àáâäãåçèéêëìíîïñòóôöõùúûüýÿÀÁÂÄÃÅÇÈÉÊËÌÍÎÏÑÒÓÔÖÕÙÚÛÜÝ';

    private const SANS = 'aaaaaaceeeeiiiinooooouuuuyyaaaaaaceeeeiiiinooooouuuuy';

    /** Ajoute « l'une de ces colonnes contient le terme », groupé entre parenthèses. */
    public static function dans(Builder $requete, array $colonnes, string $terme): void
    {
        /** @var Connection $connexion */
        $connexion = $requete->getConnection();
        self::translateSurSqlite($connexion);

        $grammaire = $connexion->getQueryGrammar();
        $motif = '%'.self::plier($terme).'%';

        $requete->where(function ($q) use ($colonnes, $grammaire, $motif) {
            foreach ($colonnes as $colonne) {
                $q->orWhereRaw(
                    'translate(lower('.$grammaire->wrap($colonne).'), ?, ?) like ?',
                    [self::ACCENTS, self::SANS, $motif]
                );
            }
        });
    }

    /** « ÉCOLE Thiès » → « ecole thies ». */
    public static function plier(string $texte): string
    {
        return strtr(mb_strtolower(trim($texte)), self::table(self::ACCENTS, self::SANS));
    }

    /** @return array<string, string> */
    private static function table(string $de, string $vers): array
    {
        return array_combine(mb_str_split($de), mb_str_split($vers));
    }

    /**
     * SQLite (tests et poste local) n'a pas `translate()` : on lui prête la
     * même, en PHP, pour que les tests passent par la requête de production.
     */
    private static function translateSurSqlite(Connection $connexion): void
    {
        $pdo = $connexion->getDriverName() === 'sqlite' ? $connexion->getPdo() : null;

        if ($pdo instanceof Sqlite) {
            $pdo->createFunction('translate', fn (?string $texte, string $de, string $vers) => $texte === null
                ? null
                : strtr($texte, self::table($de, $vers)), 3);
        }
    }
}
