<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Une page en anglais reçoit ses refus en anglais.
 *
 * Les contrôleurs écrivent en français ; `lang/en.json` donne la traduction de chaque
 * phrase, les nombres remplacés par « :n ». Une phrase absente reste en français.
 *
 * Seul « en » tout court compte : c'est notre site qui l'écrit, d'après la page ouverte.
 * Un navigateur ou l'application envoient « en-US,en;q=0.9 », la langue de l'appareil.
 */
class LangueDesErreurs
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->header('Accept-Language') !== 'en') {
            return $next($request);
        }

        // Le traducteur seul, pas `App::setLocale` : les dates des mails et des PDF
        // gardent la langue choisie par ceux qui les écrivent.
        app('translator')->setLocale('en');

        $reponse = $next($request);

        if ($reponse instanceof JsonResponse && $reponse->getStatusCode() >= 400) {
            $corps = $reponse->getData(true);

            if (is_string($corps['message'] ?? null)) {
                $corps['message'] = self::traduire($corps['message']);
            }
            foreach ((array) ($corps['errors'] ?? []) as $champ => $messages) {
                $corps['errors'][$champ] = array_map(self::traduire(...), (array) $messages);
            }

            $reponse->setData($corps);
        }

        return $reponse;
    }

    private static function traduire(string $texte): string
    {
        $nombres = [];
        $cle = preg_replace_callback('/\d+/', function ($m) use (&$nombres) {
            $nombres[] = $m[0];

            return ':n';
        }, $texte);

        $anglais = __($cle);

        return $anglais === $cle ? $texte : preg_replace_callback(
            '/:n/', function () use (&$nombres) { return array_shift($nombres); }, $anglais
        );
    }
}
