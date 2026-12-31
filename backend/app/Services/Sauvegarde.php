<?php

namespace App\Services;

use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

/**
 * La copie de la base : prise par `pg_dump`, chiffrée ici, rangée chez un autre
 * hébergeur. Tout tient en mémoire.
 * shortcut: jusqu'à une centaine de Mo compressés (2 Mo au 31 déc. 2026), puis passer par un flux.
 */
final class Sauvegarde
{
    public static function reglee(): bool
    {
        return filled(config('sauvegarde.cle_publique')) && filled(config('filesystems.disks.sauvegardes.bucket'));
    }

    /** @return array{fichier: string, octets: int} */
    public static function faire(): array
    {
        $scelle = sodium_crypto_box_seal(self::extraire(), base64_decode((string) config('sauvegarde.cle_publique'), true) ?: '');

        $disque = Storage::disk('sauvegardes');
        $fichier = 'quotidiennes/'.now()->toDateString().'.dump.scelle';
        $disque->put($fichier, $scelle);

        // La première copie du mois se garde un an.
        $duMois = 'mensuelles/'.now()->format('Y-m').'.dump.scelle';
        if (! $disque->exists($duMois)) {
            $disque->put($duMois, $scelle);
        }

        if ($disque->size($fichier) !== strlen($scelle)) {
            throw new RuntimeException('La copie rangée n’a pas la taille de la copie envoyée.');
        }

        return ['fichier' => $fichier, 'octets' => strlen($scelle)];
    }

    public static function ouvrir(string $scelle, string $clePrivee): string
    {
        $contenu = sodium_crypto_box_seal_open($scelle, base64_decode(trim($clePrivee), true) ?: '');

        return $contenu !== false ? $contenu : throw new RuntimeException('Cette clé n’ouvre pas cette copie.');
    }

    private static function extraire(): string
    {
        $base = config('database.connections.pgsql');
        // DB_URL prime, comme pour l'application elle-même.
        $base = (new \Illuminate\Support\ConfigurationUrlParser)->parseConfiguration($base);

        // Le mot de passe passe par l'environnement : dans la commande, il se lirait dans la liste des processus.
        $resultat = Process::timeout(600)
            ->env(['PGPASSWORD' => (string) ($base['password'] ?? '')])
            ->run([
                'pg_dump', '--format=custom', '--no-owner', '--no-privileges',
                '--host='.($base['host'] ?? ''), '--port='.($base['port'] ?? 5432),
                '--username='.($base['username'] ?? ''), '--dbname='.($base['database'] ?? ''),
            ]);

        if ($resultat->failed() || ! str_starts_with($resultat->output(), 'PGDMP')) {
            throw new RuntimeException('pg_dump n’a pas rendu de copie : '.trim($resultat->errorOutput()));
        }

        return $resultat->output();
    }
}
