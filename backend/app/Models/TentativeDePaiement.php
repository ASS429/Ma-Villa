<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/**
 * Une facture ouverte chez PayDunya, pour une réservation ou une commande.
 *
 * Un client recommence souvent : autre moyen, autre numéro, application fermée trop tôt.
 * Chaque facture ouverte reste payable, donc chacune reste ici.
 */
class TentativeDePaiement extends Model
{
    protected $table = 'tentatives_de_paiement';

    protected $fillable = [
        'token_paydunya', 'methode', 'telephone_payeur', 'montant', 'statut', 'en_double',
        'liens', 'reponse_prestataire', 'verifiee_le', 'traitee_le',
    ];

    protected $hidden = ['token_paydunya', 'reponse_prestataire', 'liens'];

    /** Au-delà, une facture jamais payée ne se relit plus d'elle-même. */
    public const HEURES_DE_SUIVI = 72;

    protected function casts(): array
    {
        return [
            'montant'             => 'integer',
            'en_double'           => 'boolean',
            'liens'               => 'array',
            'reponse_prestataire' => 'array',
            'verifiee_le'         => 'datetime',
            'traitee_le'          => 'datetime',
        ];
    }

    /**
     * Le paiement d'une réservation, ou la commande.
     *
     * @return MorphTo<\Illuminate\Database\Eloquent\Model, $this>
     */
    public function payable(): MorphTo
    {
        return $this->morphTo();
    }

    /** Encore payable, remplacée ou non, et assez récente pour qu'on la suive. */
    public function scopeVivante(Builder $query): Builder
    {
        return $query->whereIn('statut', ['en_attente', 'remplacee'])
            ->where('created_at', '>=', now()->subHours(self::HEURES_DE_SUIVI));
    }

    /** De l'argent est arrivé et le site ne sait pas quoi en faire : quelqu'un doit regarder. */
    public function scopeATraiter(Builder $query): Builder
    {
        return $query->whereNull('traitee_le')
            ->where(fn (Builder $q) => $q->where('en_double', true)->orWhere('statut', 'ecart'));
    }
}
