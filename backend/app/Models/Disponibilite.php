<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Disponibilite extends Model
{
    protected $fillable = ['logement_id', 'date_debut', 'date_fin', 'disponible', 'motif'];

    /**
     * La note du propriétaire (« travaux », « loué en direct ») est à lui. Cachée
     * ici et non route par route : une route oubliée la servait au public.
     */
    protected $hidden = ['motif'];

    protected function casts(): array
    {
        return [
            'date_debut' => 'date',
            'date_fin' => 'date',
            'disponible' => 'boolean',
        ];
    }

    /** @return BelongsTo<Logement, $this> */
    public function logement(): BelongsTo
    {
        return $this->belongsTo(Logement::class);
    }
}
