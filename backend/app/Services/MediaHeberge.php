<?php

namespace App\Services;

use Illuminate\Support\Facades\Storage;

/**
 * Reconnaître une photo de notre propre stockage.
 *
 * Une image hébergée ailleurs peut changer après la relecture de l'annonce, et
 * le serveur va lire lui-même ces adresses pour composer un catalogue : il ne
 * doit interroger que nos fichiers.
 */
final class MediaHeberge
{
    /** `uploads/xxx.jpg` pour une adresse à nous, `null` pour toute autre. */
    public static function chemin(?string $url): ?string
    {
        $racines = [
            rtrim(Storage::disk(config('filesystems.media'))->url(''), '/').'/',
            // Les photos d'avant le stockage objet, servies par l'API.
            rtrim((string) config('app.url'), '/').'/storage/',
            '/storage/',
        ];

        foreach ($racines as $racine) {
            if (str_starts_with((string) $url, $racine)) {
                $chemin = preg_replace('/[?#].*$/s', '', substr((string) $url, strlen($racine)));

                return str_starts_with($chemin, 'uploads/') && ! str_contains($chemin, '..') ? $chemin : null;
            }
        }

        return null;
    }
}
