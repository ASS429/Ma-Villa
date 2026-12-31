<?php

use App\Jobs\BattementDeLaFile;
use App\Models\Temoin;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

/*
|--------------------------------------------------------------------------
| Tâches périodiques
|--------------------------------------------------------------------------
*/

/*
 | Le rappel de PayDunya n'est pas une garantie : il peut ne jamais arriver.
 | Sans ce rattrapage, un versement resterait « en cours » indéfiniment et son
 | montant disparaîtrait des deux consoles à la fois — plus dans la file
 | d'attente puisqu'il est rattaché, pas encore versé puisqu'il n'a pas abouti.
 | C'est ainsi que de l'argent se perd de vue.
 |
 | Toutes les cinq minutes : assez pour que personne n'attende, assez peu pour
 | ne pas marteler l'API du prestataire. `withoutOverlapping` évite deux passes
 | simultanées sur la même transaction si l'une prend du retard.
 */
/*
 | Une demande sans reponse coute plus cher qu'un refus : le client attend, ne
 | cherche pas ailleurs, et decouvre trop tard qu'il n'a nulle part ou dormir.
 |
 | Toutes les heures : le delai est de vingt-quatre heures, une precision a
 | l'heure suffit et evite de reveiller la base toutes les cinq minutes pour
 | une requete qui ne rendra presque toujours rien.
 */
Schedule::command('passetemps:annuler-demandes-sans-reponse')
    ->hourly()
    ->withoutOverlapping()
    ->runInBackground();

// Les sessions éteintes depuis plus d'un jour ne servent plus à rien.
Schedule::command('sanctum:prune-expired --hours=24')->daily();

// La notification de PayDunya se perd, l'écran d'attente se ferme : on relit nous-mêmes.
Schedule::command('passetemps:rapprocher-les-paiements')
    ->everyFiveMinutes()
    ->withoutOverlapping()
    ->runInBackground();

Schedule::command('passetemps:suivre-reversements')
    ->everyFiveMinutes()
    ->withoutOverlapping()
    ->runInBackground();

/*
 | La politique de confidentialité annonce douze mois de conservation pour
 | une demande de service (31 octobre 2026). Une fois par jour suffit.
 */
Schedule::command('passetemps:effacer-demandes-de-service')
    ->daily()
    ->withoutOverlapping()
    ->runInBackground();

/*
 | De même pour les devis (dix ans acceptés, trois ans sans suite) et les
 | demandes particulières (trois ans), annoncés le 4 novembre 2026.
 */
Schedule::command('passetemps:effacer-devis-et-demandes')
    ->daily()
    ->withoutOverlapping()
    ->runInBackground();

/*
 | Les photos trop lourdes, chaque nuit (6 novembre 2026). Une première passe au
 | démarrage a été coupée par sa limite de deux minutes ; et un import peut encore
 | déposer une photo brute (12 PNG de 2 Mo nommés .jpg sur trois annonces). Hors du
 | démarrage, elle ne retarde jamais un déploiement. Sans rien à faire, elle ne lit
 | que le poids des fichiers.
 */
/*
 | Les petites versions des photos (31 décembre 2026). Sans rien à faire, une
 | seule requête en base.
 */
Schedule::command('passetemps:preparer-les-tailles')
    ->everyFiveMinutes()
    ->withoutOverlapping()
    ->runInBackground();

Schedule::command('passetemps:alleger-photos --appliquer --duree-max=900')
    ->dailyAt('04:00')
    ->withoutOverlapping()
    ->runInBackground();

/*
 | Les signes de vie, lus par `/api/sante` et par « Ce qui attend ». Le second passe
 | par la file : une file arrêtée ne renvoie aucun message, et aucune erreur.
 */
Schedule::call(fn () => Temoin::noter('ordonnanceur'))->everyMinute()->name('battement');
Schedule::job(new BattementDeLaFile)->everyFiveMinutes();

// Avant les autres travaux de la nuit : la copie doit précéder ce qui efface.
Schedule::command('passetemps:sauvegarder-la-base')->dailyAt('02:30')->withoutOverlapping()->runInBackground();

Schedule::command('passetemps:verifier-les-comptes')->dailyAt('05:30')->withoutOverlapping()->runInBackground();

// Au-delà d'une semaine, la console ne propose plus de renvoyer ces messages.
Schedule::command('queue:prune-failed --hours=168')->dailyAt('03:30');
