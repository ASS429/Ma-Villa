<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Avis extends Model
{
    protected $fillable = ['user_id', 'villa_id', 'note', 'commentaire'];

    /** @return BelongsTo<User, $this> */
    public function client(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * « Fatou D. » plutôt que « Fatou Diop » : un avis signé d'un nom entier
     * dit au monde où cette personne a dormi, et quand.
     */
    public function masquerLeNomComplet(): void
    {
        if (! $this->client) {
            return;
        }

        $mots = preg_split('/\s+/u', trim((string) $this->client->name)) ?: [];
        $initiale = count($mots) > 1 ? ' '.mb_strtoupper(mb_substr(end($mots), 0, 1)).'.' : '';
        $this->client->setAttribute('name', ($mots[0] ?? '').$initiale);
    }

    /** @return BelongsTo<Villa, $this> */
    public function villa(): BelongsTo
    {
        return $this->belongsTo(Villa::class);
    }
}
