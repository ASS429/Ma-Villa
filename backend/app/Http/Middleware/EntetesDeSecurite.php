<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Context;
use Symfony\Component\HttpFoundation\Response;

/**
 * L'API ne sert que du JSON, des PDF et des photos : rien à encadrer, rien à
 * exécuter. Les en-têtes du site, eux, se posent chez Render (`render.yaml`).
 */
class EntetesDeSecurite
{
    public function handle(Request $request, Closure $next): Response
    {
        // Repris dans chaque ligne de journal, travaux mis en file compris.
        if ($id = $request->header('X-Railway-Request-Id')) {
            Context::add('requete', $id);
        }

        $reponse = $next($request);

        $reponse->headers->add([
            'Strict-Transport-Security' => 'max-age=31536000',
            'X-Content-Type-Options' => 'nosniff',
            'X-Frame-Options' => 'DENY',
            'Referrer-Policy' => 'no-referrer',
        ]);

        if (str_contains((string) $reponse->headers->get('Content-Type'), 'json')) {
            $reponse->headers->set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
        }

        return $reponse;
    }
}
