<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;

/**
 * Un article de la boutique.
 *
 * PasseTemps est le seul vendeur : l'artiste est une information portée par
 * l'article, pas un compte. Voir la migration pour les trois arbitrages.
 */
class Oeuvre extends Model
{
    protected $fillable = [
        'titre', 'artiste', 'categorie', 'description', 'technique', 'dimensions',
        'annee', 'prix', 'stock', 'tailles', 'statut', 'vedette',
    ];

    protected function casts(): array
    {
        return [
            'prix'    => 'integer',
            'stock'   => 'integer',
            'tailles' => 'array',
            'annee'   => 'integer',
            'vedette' => 'boolean',
        ];
    }

    /** Avec des tailles, le stock total est leur somme, d'où que vienne l'écriture. */
    protected static function booted(): void
    {
        static::saving(function (Oeuvre $oeuvre) {
            if ($oeuvre->tailles) {
                $oeuvre->stock = array_sum(array_column($oeuvre->tailles, 'stock'));
            }
        });
    }

    /** Les exemplaires disponibles : de cette taille, ou de l'article sans tailles. */
    public function stockDe(?string $taille): int
    {
        return $this->tailles
            ? (int) (collect($this->tailles)->firstWhere('nom', $taille)['stock'] ?? 0)
            : $this->stock;
    }

    /**
     * Retirer (négatif) ou rendre (positif) des exemplaires. À appeler sur une
     * ligne verrouillée.
     *
     * Une commande passée avant la saisie des tailles n'en porte pas : la rendre
     * ne change rien ici, l'administrateur ajoute l'exemplaire à sa taille.
     */
    public function bougerLeStock(int $nombre, ?string $taille): void
    {
        if ($this->tailles) {
            $tailles = collect($this->tailles);

            // Retirée de la fiche entre-temps : l'exemplaire rendu la fait revenir.
            if ($taille !== null && ! $tailles->contains('nom', $taille)) {
                $tailles->push(['nom' => $taille, 'stock' => 0]);
            }

            $this->tailles = $tailles
                ->map(fn (array $t) => $t['nom'] === $taille ? [...$t, 'stock' => $t['stock'] + $nombre] : $t)
                ->all();
        } else {
            $this->stock += $nombre;
        }

        $this->save();
    }

    /** @return MorphMany<Photo, $this> */
    public function photos(): MorphMany
    {
        return $this->morphMany(Photo::class, 'photoable')->orderBy('ordre');
    }

    /** @return HasMany<CommandeLigne, $this> */
    public function lignesDeCommande(): HasMany
    {
        return $this->hasMany(CommandeLigne::class);
    }

    /**
     * Ce qui est visible du public.
     *
     * Un article vendu **reste visible** : la fiche est indexée, et une galerie
     * qui efface ce qu'elle a vendu perd la preuve qu'elle vend. Seul le
     * brouillon est caché.
     */
    public function scopeVisible(Builder $query): Builder
    {
        return $query->whereIn('statut', ['publiee', 'vendue']);
    }

    /** Ce qui peut encore être acheté. */
    public function scopeAchetable(Builder $query): Builder
    {
        return $query->where('statut', 'publiee');
    }

    public function scopeDeCategorie(Builder $query, string $categorie): Builder
    {
        return $query->where('categorie', $categorie);
    }

    /**
     * Publiée **et** encore en stock.
     *
     * Le premier catalogue supposait des pièces uniques ; les articles réels
     * sont pour la plupart reproductibles. Sans la quantité, commander un
     * bracelet aurait fait disparaître les bracelets.
     */
    public function estAchetable(): bool
    {
        return $this->statut === 'publiee' && $this->stock > 0;
    }

    /** Le libellé de sa catégorie, ou la clé brute si elle a disparu. */
    public function nomDeCategorie(): string
    {
        return config("boutique.categories.{$this->categorie}.nom", $this->categorie);
    }
}
