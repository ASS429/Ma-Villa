<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Temoin;
use Illuminate\Http\JsonResponse;

/**
 * Lue de l'extérieur toutes les demi-heures. `/up` dit que le serveur répond ;
 * ici, que la base, les tâches automatiques et l'envoi des messages tournent.
 * Publique : elle ne dit que oui ou non, le détail est dans la console.
 */
class SanteController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $ok = rescue(fn () => Temoin::vivant('ordonnanceur') && Temoin::vivant('file'), false);

        return response()->json(['ok' => $ok], $ok ? 200 : 503)->header('Cache-Control', 'no-store');
    }
}
