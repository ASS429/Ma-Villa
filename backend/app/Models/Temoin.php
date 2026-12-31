<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Quand une tâche a donné signe de vie pour la dernière fois, et ce qu'elle a trouvé. */
class Temoin extends Model
{
    protected $table = 'temoins';

    protected $primaryKey = 'cle';

    protected $keyType = 'string';

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = ['cle', 'le', 'detail'];

    /** Le silence toléré, en minutes. L'ordonnanceur bat chaque minute, la file toutes les cinq. */
    public const SILENCE = ['ordonnanceur' => 10, 'file' => 20, 'sauvegarde' => 36 * 60];

    protected function casts(): array
    {
        return ['le' => 'datetime', 'detail' => 'array'];
    }

    public static function noter(string $cle, ?array $detail = null): void
    {
        static::updateOrCreate(['cle' => $cle], ['le' => now(), 'detail' => $detail]);
    }

    /** Vu il y a peu ? Jamais vu : non. */
    public static function vivant(string $cle): bool
    {
        return static::whereKey($cle)->where('le', '>=', now()->subMinutes(self::SILENCE[$cle]))->exists();
    }
}
