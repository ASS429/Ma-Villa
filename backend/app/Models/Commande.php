<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;

/**
 * Une commande d'articles.
 *
 * Ses `lignes` disent ce qu'elle contient. `oeuvre_id`, `oeuvre_titre`,
 * `oeuvre_artiste`, `taille` et `quantite` n'en sont que le résumé (le premier
 * article), gardé pour l'application mobile déjà distribuée ; `montant_oeuvre`
 * est le total des lignes. Titres et prix sont recopiés à la commande — un
 * changement de prix ne doit jamais réécrire une vente passée.
 */
class Commande extends Model
{
    protected $fillable = [
        'user_id', 'oeuvre_id',
        'oeuvre_titre', 'oeuvre_artiste', 'taille', 'quantite', 'montant_oeuvre',
        'zone_livraison', 'frais_livraison', 'montant_total',
        'destinataire', 'telephone', 'adresse', 'ville', 'note',
        'mode_paiement', 'statut_paiement', 'statut',
        'reference', 'token_paydunya', 'url_paiement', 'url_application',
        'reponse_prestataire', 'paye_le', 'expediee_le', 'livree_le', 'remboursee_le',
    ];

    protected function casts(): array
    {
        return [
            'quantite'            => 'integer',
            'montant_oeuvre'      => 'integer',
            'frais_livraison'     => 'integer',
            'montant_total'       => 'integer',
            'reponse_prestataire' => 'array',
            'paye_le'             => 'datetime',
            'expediee_le'         => 'datetime',
            'livree_le'           => 'datetime',
            'remboursee_le'       => 'datetime',
        ];
    }

    /**
     * Le jeton de facture identifie la transaction chez le prestataire : qui le
     * détient peut agir dessus. La réponse brute peut porter des données du
     * payeur. Ni l'un ni l'autre n'a sa place dans une réponse d'API.
     */
    protected $hidden = ['token_paydunya', 'reponse_prestataire'];

    /** @return BelongsTo<User, $this> */
    public function client(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * Toutes les factures ouvertes chez PayDunya, `token_paydunya` n'étant que la dernière.
     *
     * @return MorphMany<TentativeDePaiement, $this>
     */
    public function tentatives(): MorphMany
    {
        return $this->morphMany(TentativeDePaiement::class, 'payable');
    }

    /** @return HasMany<CommandeLigne, $this> */
    public function lignes(): HasMany
    {
        return $this->hasMany(CommandeLigne::class)->orderBy('id');
    }

    /** @return BelongsTo<Oeuvre, $this> */
    public function oeuvre(): BelongsTo
    {
        return $this->belongsTo(Oeuvre::class);
    }

    /**
     * Une commande qui immobilise l'article.
     *
     * Une commande annulée la libère ; toutes les autres la retiennent, y
     * compris une commande à régler à la livraison qui n'a rien encaissé.
     * C'est voulu : l'acheteur s'est engagé, et vendre deux fois la même
     * toile est le seul incident qu'une galerie ne peut pas rattraper.
     */
    public function scopeImmobilisante(Builder $query): Builder
    {
        return $query->where('statut', '!=', 'annulee');
    }

    /** « T-shirt · M × 2, Panier » : ce qu'il faut préparer, d'un seul tenant. */
    public function article(): string
    {
        return $this->lignes->map->libelle()->join(', ');
    }

    public function estReglee(): bool
    {
        return $this->statut_paiement === 'reussi'
            || ($this->mode_paiement === 'livraison' && $this->statut === 'livree');
    }

    /** Reste-t-il quelque chose à payer en ligne ? */
    public function attendUnReglement(): bool
    {
        return $this->mode_paiement === 'en_ligne'
            && $this->statut_paiement !== 'reussi'
            && $this->statut !== 'annulee';
    }

    public const STATUTS = [
        'en_attente' => 'En attente',
        'confirmee'  => 'Confirmée',
        'expediee'   => 'Expédiée',
        'livree'     => 'Livrée',
        'annulee'    => 'Annulée',
    ];

    public const MODES = [
        'en_ligne'  => 'Payé en ligne',
        'livraison' => 'Paiement à la livraison',
    ];
}
