<?php

namespace App\Providers;

use App\Services\PayDunya;
use App\Services\Telephone;
use Illuminate\Mail\Events\MessageSending;
use Illuminate\Mail\Markdown;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Symfony\Component\Mime\Address;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Résolu à la demande plutôt qu'en singleton : la configuration change
        // d'un test à l'autre, et un singleton figerait les clés du premier.
        $this->app->bind(PayDunya::class, fn () => PayDunya::depuisConfig());
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Hors production, une relation chargée ligne par ligne, une colonne absente de
        // `$fillable` ou un attribut non lu lèvent une erreur au lieu de passer en silence.
        Model::shouldBeStrict(! $this->app->isProduction());

        $this->poserLAdresseDeReponse();
        $this->poserLesLimitesDeDebit();

        // Les mails glissent dans leur texte des noms choisis par les
        // utilisateurs — le sien, celui d'une annonce. Sans cela, un nom
        // comme « [Gagnez 100 000 F](https://piege.example) » devenait un
        // vrai lien dans un mail signé PasseTemps.
        Markdown::withSecuredEncoding();
    }

    /**
     * Fait retomber les réponses sur une boîte qui existe.
     *
     * Expédier depuis un domaine n'est pas y recevoir. Un service d'envoi
     * écrit au nom de `contact@passetemps.sn` sans qu'aucune boîte n'existe
     * derrière : le message part, arrive, et la réponse rebondit — au moment
     * précis où quelqu'un cherche de l'aide.
     *
     * `Reply-To` sépare les deux rôles : l'expéditeur porte le domaine de la
     * marque, ce que réclament SPF et DKIM ; les réponses vont ailleurs.
     *
     * ⚠️ **Surtout pas `Mail::alwaysReplyTo()` ici.** Cette méthode résout le
     * gestionnaire de courrier, donc construit le transport — et un transport
     * dont la clé manque lève au démarrage. L'application entière refuserait
     * alors de répondre, pour une en-tête d'amabilité. On écoute l'événement
     * d'envoi : rien n'est construit tant que rien ne part.
     */
    private function poserLAdresseDeReponse(): void
    {
        $adresse = config('mail.reply_to.address');

        if (blank($adresse)) {
            return;
        }

        Event::listen(function (MessageSending $evenement) use ($adresse) {
            $message = $evenement->message;

            // Un message qui porte déjà la sienne la garde : une réponse
            // dirigée exprès vaut mieux qu'un réglage global.
            if ($message->getReplyTo() !== []) {
                return;
            }

            $message->replyTo(new Address($adresse, (string) config('mail.reply_to.name')));
        });
    }

    /**
     * Des plafonds larges : ils arrêtent une boucle ou un robot, pas un usage
     * soutenu. Ceux qui sont plus serrés restent écrits sur leur route.
     *
     * Les lectures publiques se comptent par adresse, et beaucoup d'abonnés
     * mobiles partagent la même chez un opérateur : d'où dix par seconde.
     */
    private function poserLesLimitesDeDebit(): void
    {
        $qui = fn (Request $r) => $r->user()?->id ?? $r->ip();

        RateLimiter::for('lecture', fn (Request $r) => Limit::perMinute(600)->by($r->ip()));
        RateLimiter::for('compte', fn (Request $r) => $r->isMethodSafe()
            ? Limit::perMinute(300)->by('lit|'.$qui($r))
            : Limit::perMinute(60)->by('ecrit|'.$qui($r)));

        // Chaque appel crée une facture chez PayDunya, ou l'interroge. L'écran
        // d'attente relit toutes les trois à cinq secondes.
        RateLimiter::for('paiement', fn (Request $r) => Limit::perMinute(6)->by($qui($r)));
        RateLimiter::for('suivi', fn (Request $r) => Limit::perMinute(40)->by($qui($r)));
        RateLimiter::for('rappel', fn (Request $r) => Limit::perMinute(120)->by($r->ip()));

        // Les formulaires ouverts à tous. Les plafonds du jour ne comptent que les
        // demandes reçues : une saisie à corriger n'en consomme pas.
        RateLimiter::for('demande', function (Request $r) {
            $recue = fn ($reponse) => $reponse->getStatusCode() === 201;
            $assez = fn (Request $r, array $enTetes) => response()->json(['message' => $r->input('langue') === 'en'
                ? 'We already have several requests from you today. For anything else, call us or write on WhatsApp.'
                : 'Nous avons déjà plusieurs demandes de votre part aujourd’hui. Pour la suite, appelez-nous ou écrivez-nous sur WhatsApp.',
            ], 429, $enTetes);
            $numero = is_string($r->input('telephone')) ? Telephone::local($r->input('telephone')) : '';

            return array_filter([
                Limit::perMinute(5)->by('minute|'.$r->ip()),
                Limit::perDay(100)->by('jour|'.$r->ip())->after($recue)->response($assez),
                $numero === '' ? null : Limit::perDay(6)->by('numero|'.$numero)->after($recue)->response($assez),
            ]);
        });

        // Le stockage se paie au volume : dix annonces complètes par jour.
        RateLimiter::for('televersement', fn (Request $r) => [
            Limit::perMinute(40)->by('minute|'.$qui($r)),
            Limit::perDay(400)->by('jour|'.$qui($r)),
        ]);
    }
}
