<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Un article d'une commande, dans une taille. Titre et prix sont figés à la commande. */
class CommandeLigne extends Model
{
    public $timestamps = false;

    protected $fillable = ['oeuvre_id', 'titre', 'artiste', 'taille', 'quantite', 'montant'];

    protected function casts(): array
    {
        return ['quantite' => 'integer', 'montant' => 'integer'];
    }

    /** @return BelongsTo<Commande, $this> */
    public function commande(): BelongsTo
    {
        return $this->belongsTo(Commande::class);
    }

    /** @return BelongsTo<Oeuvre, $this> */
    public function oeuvre(): BelongsTo
    {
        return $this->belongsTo(Oeuvre::class);
    }

    /** « T-shirt · M × 2 » */
    public function libelle(): string
    {
        return $this->titre
            .($this->taille ? " · {$this->taille}" : '')
            .($this->quantite > 1 ? " × {$this->quantite}" : '');
    }
}
