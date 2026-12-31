<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Avis;
use App\Models\Commande;
use App\Models\DemandeService;
use App\Models\DemandeParticuliere;
use App\Models\Devis;
use App\Models\Paiement;
use App\Models\Reservation;
use App\Models\Reversement;
use App\Models\Temoin;
use App\Models\TentativeDePaiement;
use App\Models\Villa;
use App\Services\Relecture;
use App\Services\Sauvegarde;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;

/**
 * Ce qui attend une décision.
 *
 * L'écran d'accueil de la console listait des chiffres — combien
 * d'utilisateurs, combien de réservations. Aucun ne répond à la seule question
 * qu'un exploitant se pose en ouvrant l'application le matin : **ai-je du
 * travail ?** Pour le savoir, il fallait ouvrir neuf pages une par une, et
 * l'absence de travail coûtait le même temps que sa présence.
 *
 * Ce contrôleur rassemble tout ce qui réclame une main humaine. Trois règles
 * le gouvernent :
 *
 *   — **rien à faire produit une liste vide**, pas une liste de zéros. Une
 *     ligne « 0 annonce à valider » se lit encore, donc se paie ;
 *   — **chaque ligne dit pourquoi elle est là**, et ce qu'elle coûte si on
 *     l'ignore. Un compteur seul n'aide pas à choisir entre deux files ;
 *   — **aucune sonde réseau n'est lancée ici.** L'écran s'ouvre plusieurs fois
 *     par jour ; interroger PayDunya à chaque fois serait lent et inutile. On
 *     ne lit que ce que la configuration dit d'elle-même, et on renvoie vers
 *     la sonde complète pour le reste.
 */
class AttentesController extends Controller
{
    /** Au-delà, une annonce en attente n'est plus un délai mais un oubli. */
    private const VILLA_VIEILLE_JOURS = 3;

    /** Au-delà, un brouillon n'est plus une soirée inachevée mais un blocage. */
    private const BROUILLON_VIEUX_JOURS = 2;

    /** Une note basse récente vaut examen : c'est le signalement du pauvre. */
    private const AVIS_FENETRE_JOURS = 14;

    public function __invoke(): JsonResponse
    {
        $lignes = array_values(array_filter([
            ...$this->paiementsATraiter(),
            ...$this->comptesQuiNeTombentPasJuste(),
            $this->tachesArretees(),
            $this->messagesNonPartis(),
            $this->sauvegarde(),
            $this->demandesDeReservation(),
            $this->transmissionsDues(),
            $this->demandesDeService(),
            $this->servicesAReverser(),
            $this->demandesParticulieres(),
            $this->devisEnLigne(),
            $this->annoncesAValider(),
            $this->annoncesModifiees(),
            $this->brouillonsBloques(),
            $this->annulationsDemandees(),
            $this->soldesAttendus(),
            $this->versementsDus(),
            $this->versementsEnPanne(),
            $this->commandesARembourser(),
            $this->commandesImpayees(),
            $this->commandesAExpedier(),
            $this->avisSeveres(),
            ...$this->sondes(),
        ]));

        // L'ordre de la file : d'abord ce qui bloque quelqu'un d'autre.
        $rang = ['urgent' => 0, 'action' => 1, 'calme' => 2];
        usort($lignes, fn ($a, $b) => $rang[$a['gravite']] <=> $rang[$b['gravite']]);

        return response()->json([
            'lignes'    => $lignes,
            'total'     => count($lignes),
            'fonds'     => $this->fonds(),
            'genere_le' => now()->toIso8601String(),
        ]);
    }

    /* ══ Les lignes ═══════════════════════════════════════════════ */

    /**
     * Les voyageurs qui attendent une réponse sur un transport ou un repas.
     *
     * Les pages des services promettent une réponse sous deux heures : passé ce
     * délai, la ligne monte en urgence, parce que c'est une promesse publiée.
     * Et c'est la seule trace d'une demande dont le message WhatsApp n'est
     * jamais parti.
     */
    /**
     * Un événement, un groupe, un séminaire : le client attend une réponse
     * qu'aucun écran ne lui donnera. Urgente après une journée.
     */
    private function demandesParticulieres(): ?array
    {
        $nouvelles = DemandeParticuliere::where('statut', 'nouvelle');
        $compte = (clone $nouvelles)->count();

        if ($compte === 0) {
            return null;
        }

        $plusAncienne = (clone $nouvelles)->min('created_at');
        $heures = $plusAncienne ? (int) Carbon::parse($plusAncienne)->diffInHours(now()) : 0;

        return [
            'cle'          => 'demandes_particulieres',
            'gravite'      => $heures >= 24 ? 'urgent' : 'action',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? 'Une demande particulière attend une réponse'
                : "{$compte} demandes particulières attendent une réponse",
            'detail'       => $heures >= 24
                ? "La plus ancienne attend depuis {$heures} h."
                : 'Événement, groupe ou long séjour : répondez sur WhatsApp ou par e-mail, puis établissez un devis.',
            'lien'         => '/admin/demandes-particulieres',
            'libelle_lien' => 'Répondre',
        ];
    }

    /**
     * Les devis établis en ligne : le client attend qu'on lui confirme les
     * disponibilités, et rien d'autre ne lui répondra.
     */
    private function devisEnLigne(): ?array
    {
        $compte = Devis::where('origine', 'site')->whereNull('suivi_le')->count();

        if ($compte === 0) {
            return null;
        }

        return [
            'cle'          => 'devis_en_ligne',
            'gravite'      => 'action',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? 'Un devis demandé en ligne attend votre appel'
                : "{$compte} devis demandés en ligne attendent votre appel",
            'detail'       => 'Le client attend qu’on lui confirme les disponibilités et le règlement.',
            'lien'         => '/admin/devis?origine=site',
            'libelle_lien' => 'Voir les devis',
        ];
    }

    private function demandesDeService(): ?array
    {
        $nouvelles = DemandeService::where('statut', 'nouvelle');
        $compte = (clone $nouvelles)->count();

        if ($compte === 0) {
            return null;
        }

        $delai = (int) config('prestations.delai_reponse_heures', 2);
        $plusAncienne = (clone $nouvelles)->min('created_at');
        $heures = $plusAncienne ? (int) Carbon::parse($plusAncienne)->diffInHours(now()) : 0;
        $enRetard = $heures >= $delai;

        return [
            'cle'          => 'demandes_service',
            'gravite'      => $enRetard ? 'urgent' : 'action',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? 'Une demande de service attend une réponse'
                : "{$compte} demandes de service attendent une réponse",
            'detail'       => $enRetard
                ? "La plus ancienne attend depuis {$heures} h, alors que la page promet une réponse sous {$delai} h."
                : "La page promet une réponse sous {$delai} h, sur WhatsApp.",
            'lien'         => '/admin/demandes',
            'libelle_lien' => 'Répondre',
        ];
    }

    /**
     * Une demande de réservation sans réponse s'annule seule au bout du délai.
     * Sur un compte que personne n'ouvre, c'est la console qui répond : la
     * ligne devient urgente à mi-délai, quand il reste de quoi joindre le
     * gérant.
     */
    private function demandesDeReservation(): ?array
    {
        $attente = Reservation::where('statut', 'en_attente');
        $compte = (clone $attente)->count();

        if ($compte === 0) {
            return null;
        }

        $delai = (int) config('reservations.delai_reponse_heures');
        $plusAncienne = (clone $attente)->min('created_at');
        $heures = $plusAncienne ? (int) Carbon::parse($plusAncienne)->diffInHours(now()) : 0;
        $restant = max(0, $delai - $heures);

        return [
            'cle'          => 'demandes_reservation',
            'gravite'      => $heures * 2 >= $delai ? 'urgent' : 'action',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? 'Une demande de réservation attend une réponse'
                : "{$compte} demandes de réservation attendent une réponse",
            'detail'       => "Sans réponse, elle s'annule seule : la plus ancienne dans {$restant} h.",
            'lien'         => '/admin/reservations',
            'libelle_lien' => 'Répondre',
        ];
    }

    /**
     * Le client a payé un trajet, le transporteur attend sa part. Elle lui est due une
     * fois le trajet fait : avant, c'est de l'argent à garder, pas encore à envoyer.
     */
    private function servicesAReverser(): ?array
    {
        $dus = DemandeService::query()->aReverser()
            ->whereDate('date_service', '<=', now()->toDateString())
            ->get(['id', 'part_prestataire', 'prestataire', 'date_service']);

        if ($dus->isEmpty()) {
            return null;
        }

        $compte = $dus->count();
        $qui = $dus->pluck('prestataire')->filter()->unique()->values();
        $vieux = $dus->filter(fn (DemandeService $d) => $d->date_service->lt(now()->subDays(2)->startOfDay()))->count();

        return [
            'cle'          => 'services_a_reverser',
            'gravite'      => $vieux > 0 ? 'urgent' : 'action',
            'compte'       => $compte,
            'montant'      => (int) $dus->sum('part_prestataire'),
            'titre'        => $compte === 1
                ? 'Un trajet fait, sa part à reverser'
                : "{$compte} trajets faits, leur part à reverser",
            'detail'       => ($qui->count() === 1 ? "À {$qui->first()}. " : '')
                .($vieux > 0 ? 'Le plus ancien a eu lieu il y a plus de deux jours.' : 'Le trajet a eu lieu : la part n’est plus à nous.'),
            'lien'         => '/admin/demandes?argent=a_reverser',
            'libelle_lien' => 'Reverser',
        ];
    }

    /** L'argent du circuit des associés leur est dû dès le paiement. */
    private function transmissionsDues(): ?array
    {
        $dus = Paiement::query()->aTransmettre()->get();

        if ($dus->isEmpty()) {
            return null;
        }

        $compte = $dus->count();

        return [
            'cle'          => 'transmissions',
            'gravite'      => 'urgent',
            'compte'       => $compte,
            'montant'      => $dus->sum(fn (Paiement $p) => $p->aTransmettre()),
            'titre'        => $compte === 1
                ? 'Un paiement à transmettre aux associés'
                : "{$compte} paiements à transmettre aux associés",
            'detail'       => 'Leur part leur revient à chaque paiement, frais PayDunya déduits.',
            'lien'         => '/admin/reservations',
            'libelle_lien' => 'Transmettre',
        ];
    }

    private function annoncesAValider(): ?array
    {
        $compte = Villa::where('statut', 'en_attente')->count();

        if ($compte === 0) {
            return null;
        }

        $plusAncienne = Villa::where('statut', 'en_attente')->min('created_at');
        $jours = $plusAncienne ? (int) Carbon::parse($plusAncienne)->diffInDays(now()) : 0;
        $vieille = $jours >= self::VILLA_VIEILLE_JOURS;

        return [
            'cle'          => 'villas',
            'gravite'      => $vieille ? 'urgent' : 'action',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? 'Une annonce attend votre validation'
                : "{$compte} annonces attendent votre validation",
            'detail'       => $vieille
                ? "La plus ancienne attend depuis {$jours} jours. Un propriétaire sans réponse ne relance pas : il publie ailleurs."
                : "Tant qu'elles ne sont pas validées, elles n'existent pour personne.",
            'lien'         => '/admin/villas',
            'libelle_lien' => 'Examiner',
        ];
    }

    /**
     * Des annonces en ligne dont le texte ou les photos ont changé. Celles qui donnent un
     * numéro ou un lien passent en tête : le client réserverait sans nous.
     */
    private function annoncesModifiees(): ?array
    {
        $modifiees = Villa::where('statut', 'validee')->whereNotNull('modifiee_apres_validation_le')
            ->with('logements:id,villa_id,nom,description')
            ->get(['id', 'nom', 'description', 'adresse']);

        if ($modifiees->isEmpty()) {
            return null;
        }

        $compte = $modifiees->count();
        $avec = $modifiees->filter(fn (Villa $v) => Relecture::aDesCoordonnees($v))->count();

        return [
            'cle'          => 'annonces_modifiees',
            'gravite'      => $avec > 0 ? 'urgent' : 'calme',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? 'Une annonce en ligne est à relire'
                : "{$compte} annonces en ligne sont à relire",
            'detail'       => match (true) {
                $avec === 0 => 'Leur propriétaire a changé le texte ou les photos depuis votre validation.',
                $avec === 1 => 'Une annonce donne un numéro, un lien ou invite à appeler : le client peut réserver sans PasseTemps.',
                default     => "{$avec} annonces donnent un numéro, un lien ou invitent à appeler : le client peut réserver sans PasseTemps.",
            },
            'lien'         => '/admin/villas?statut=modifiees',
            'libelle_lien' => 'Relire',
        ];
    }

    /**
     * Les propriétaires restés en chemin.
     *
     * Une annonce naît en brouillon et n'existe pour personne tant que son
     * propriétaire n'a pas franchi les six étapes. Celui qui bloque ne
     * réclame pas : il croit avoir publié, ne voit rien venir, et s'en va.
     *
     * Le seuil est volontairement plus long que pour une validation : un
     * brouillon de la veille est quelqu'un qui n'a pas fini sa soirée, pas
     * quelqu'un en difficulté.
     */
    private function brouillonsBloques(): ?array
    {
        $vieux = Villa::where('statut', 'brouillon')
            ->where('created_at', '<', now()->subDays(self::BROUILLON_VIEUX_JOURS))
            ->count();

        if ($vieux === 0) {
            return null;
        }

        return [
            'cle'          => 'brouillons',
            'gravite'      => 'action',
            'compte'       => $vieux,
            'titre'        => $vieux === 1
                ? 'Une annonce est restée en brouillon'
                : "{$vieux} annonces sont restées en brouillon",
            'detail'       => 'Leurs propriétaires ont commencé sans aller au bout. '
                . "L'écran dit ce qu'il leur manque : un appel suffit souvent.",
            'lien'         => '/admin/villas?statut=brouillon',
            'libelle_lien' => 'Voir',
        ];
    }

    /**
     * Les clients qui attendent une décision sur leur argent.
     *
     * Passe avant les versements dus : quelqu'un attend d'être remboursé, et
     * chaque jour qui passe le convainc un peu plus qu'on garde sa mise.
     */
    private function annulationsDemandees(): ?array
    {
        $demandes = Reservation::attendUneDecisionDeRemboursement()
            ->get(['id', 'annulation_demandee_le']);

        if ($demandes->isEmpty()) {
            return null;
        }

        $plusVieille = $demandes->min('annulation_demandee_le');
        $jours = $plusVieille ? (int) Carbon::parse($plusVieille)->diffInDays(now()) : 0;
        $compte = $demandes->count();

        return [
            'cle'          => 'annulations',
            'gravite'      => $jours >= 2 ? 'urgent' : 'action',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? "Un client demande l'annulation de sa réservation"
                : "{$compte} clients demandent l'annulation de leur réservation",
            'detail'       => $jours > 0
                ? "La plus ancienne attend depuis {$jours} jours. Son argent est chez nous, et le silence se lit comme un refus."
                : "Leur argent est chez nous tant que la décision n'est pas prise.",
            'lien'         => '/admin/remboursements',
            'libelle_lien' => 'Décider',
        ];
    }

    /**
     * Des acomptes reçus à la main, et le reste qui n'arrive pas. Tant qu'un dossier reste
     * ouvert, le propriétaire n'est pas payé : rien d'autre ne le rappellerait.
     */
    private function soldesAttendus(): ?array
    {
        $aujourdhui = now()->toDateString();
        $dossiers = Paiement::query()->soldeOuvert()
            ->whereHas('reservation', fn ($q) => $q->whereDate('date_debut', '<=', now()->addDays(3)->toDateString()))
            ->with('reservation:id,date_fin')
            ->get();

        if ($dossiers->isEmpty()) {
            return null;
        }

        $compte = $dossiers->count();
        $termines = $dossiers->filter(fn (Paiement $p) => $p->reservation->date_fin->toDateString() <= $aujourdhui)->count();
        $montant = number_format((float) $dossiers->sum('solde'), 0, ',', "\u{00A0}");

        return [
            'cle'          => 'soldes',
            'gravite'      => $termines > 0 ? 'urgent' : 'action',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? 'Un client doit encore le solde de son séjour'
                : "{$compte} clients doivent encore le solde de leur séjour",
            'detail'       => "{$montant}\u{00A0}FCFA à recevoir, pour des séjours commencés ou qui commencent sous trois jours. Tant que le dossier reste ouvert, le propriétaire n’est pas payé.",
            'lien'         => '/admin/reglements',
            'libelle_lien' => 'Voir les soldes',
        ];
    }

    private function versementsDus(): ?array
    {
        $du = (float) Paiement::query()->exigible()->sum('montant_proprietaire');

        if ($du <= 0) {
            return null;
        }

        // Combien de propriétaires, et depuis quand attend le premier. Un
        // total sans ces deux nombres ne dit pas s'il faut agir aujourd'hui.
        $proprietaires = Paiement::query()->exigible()
            ->with('reservation.logement.villa:id,user_id')
            ->get()
            ->pluck('reservation.logement.villa.user_id')
            ->filter()
            ->unique()
            ->count();

        $plusVieux = Paiement::query()->exigible()->min('paye_le');
        $jours = $plusVieux ? (int) Carbon::parse($plusVieux)->diffInDays(now()) : 0;

        $automatique = (bool) config('paiement.reversement.automatique');

        return [
            'cle'          => 'versements',
            // Sans déboursement automatique, c'est un geste manuel qui n'a
            // aucune chance de se faire tout seul : la ligne monte d'un cran.
            'gravite'      => (! $automatique || $jours >= 3) ? 'urgent' : 'action',
            'compte'       => $proprietaires,
            'montant'      => $du,
            'titre'        => $proprietaires === 1
                ? 'Un propriétaire attend son versement'
                : "{$proprietaires} propriétaires attendent leur versement",
            'detail'       => $jours > 0
                ? "Séjours terminés, argent encaissé : le plus ancien attend depuis {$jours} jours."
                : 'Séjours terminés, argent encaissé, rien de versé.',
            'lien'         => '/admin/reversements',
            'libelle_lien' => 'Verser',
        ];
    }

    /**
     * Un versement parti et jamais conclu.
     *
     * C'est le cas le plus dangereux du lot : contrairement à un versement dû,
     * personne ne le voit venir. Le propriétaire croit être payé, la
     * plateforme croit avoir payé, et seul le statut dit le contraire.
     */
    private function versementsEnPanne(): ?array
    {
        $echoues = Reversement::where('statut', 'echoue')->count();
        $enCours = Reversement::where('statut', 'en_cours')
            ->where('created_at', '<', now()->subHour())
            ->count();

        if ($echoues + $enCours === 0) {
            return null;
        }

        $morceaux = [];
        if ($echoues > 0) {
            $morceaux[] = $echoues === 1
                ? 'un versement a échoué'
                : "{$echoues} versements ont échoué";
        }
        if ($enCours > 0) {
            $morceaux[] = $enCours === 1
                ? "un versement est en cours depuis plus d'une heure"
                : "{$enCours} versements sont en cours depuis plus d'une heure";
        }

        return [
            'cle'          => 'versements_panne',
            'gravite'      => 'urgent',
            'compte'       => $echoues + $enCours,
            'titre'        => ucfirst(implode(' et ', $morceaux)),
            'detail'       => 'Le propriétaire se croit payé. Seul le statut dit le contraire.',
            'lien'         => '/admin/reversements',
            'libelle_lien' => 'Reprendre',
        ];
    }

    /**
     * De l'argent reçu que le site ne sait pas ranger : payé deux fois, ou d'un montant
     * inattendu. Une ligne chacun, puisqu'il faut un nom et un numéro pour agir, et le geste
     * qui la referme est là : aucun autre écran ne les montre.
     *
     * @return list<array<string, mixed>>
     */
    private function paiementsATraiter(): array
    {
        return TentativeDePaiement::aTraiter()->with('payable')->oldest('id')->get()
            ->map(function (TentativeDePaiement $t) {
                $commande = $t->payable instanceof Commande;
                $quoi = $commande ? "Commande {$t->payable->reference}" : "Réservation n° {$t->payable?->reservation_id}";
                $numero = $t->telephone_payeur ? " depuis le {$t->telephone_payeur}" : '';

                return [
                    'cle'          => "paiement_a_traiter_{$t->id}",
                    'gravite'      => 'urgent',
                    'compte'       => 1,
                    'montant'      => $t->montant,
                    'titre'        => $t->en_double ? 'Un client a payé deux fois' : 'Un paiement n’a pas le montant attendu',
                    'detail'       => $t->en_double
                        ? "{$quoi}, déjà réglée, a été payée une seconde fois{$numero}. Rendez ce montant au client."
                        : "{$quoi} : PayDunya annonce un autre montant que celui demandé, ci-dessous. Rien n’a été confirmé. Vérifiez dans votre tableau de bord PayDunya.",
                    'lien'         => $commande ? '/admin/commandes' : '/admin/reservations',
                    'libelle_lien' => $commande ? 'Voir les commandes' : 'Voir les réservations',
                    'geste'        => [
                        'url'     => "/admin/tentatives/{$t->id}/traitee",
                        'libelle' => $t->en_double ? 'C’est rendu' : 'C’est vérifié',
                        'confirmation' => $t->en_double
                            ? 'Confirmez-vous avoir rendu '.number_format($t->montant, 0, ',', "\u{00A0}")."\u{00A0}FCFA au client ?"
                            : 'Confirmez-vous avoir vérifié ce paiement ? La ligne disparaîtra.',
                    ],
                ];
            })->all();
    }

    /**
     * Ce que le contrôle de la nuit a trouvé. Une ligne par écart, cinq au plus : au-delà,
     * c'est une même cause, et la file ne doit pas y disparaître.
     *
     * @return list<array<string, mixed>>
     */
    private function comptesQuiNeTombentPasJuste(): array
    {
        $ecarts = array_slice(Temoin::find('comptes')?->detail ?? [], 0, 5);

        return array_map(fn (array $ecart, int $i) => [
            'cle'          => "comptes_{$i}",
            'gravite'      => 'urgent',
            'compte'       => 1,
            'titre'        => 'Les comptes ne tombent pas juste',
            'detail'       => $ecart['texte'].' Rien n’a été modifié : regardez ce dossier avant tout versement.',
            'lien'         => $ecart['lien'],
            'libelle_lien' => 'Ouvrir',
            'geste'        => [
                'url'          => '/admin/comptes/verifier',
                'libelle'      => 'Revérifier',
                'confirmation' => 'Relire tous les comptes maintenant ? Rien ne sera modifié.',
            ],
        ], $ecarts, array_keys($ecarts));
    }

    public function reverifierLesComptes(): JsonResponse
    {
        Artisan::call('passetemps:verifier-les-comptes');

        return response()->json(['ecarts' => count(Temoin::find('comptes')->detail)]);
    }

    /**
     * Ce qui tourne en arrière-plan s'est arrêté. Rien ne tombe en panne à l'écran : les
     * messages ne partent plus et les paiements ne se relisent plus, en silence.
     */
    private function tachesArretees(): ?array
    {
        $vus = Temoin::whereIn('cle', ['ordonnanceur', 'file'])->pluck('le', 'cle');
        // L'ordonnanceur sonde la file : arrêté, il les rend muets tous les deux.
        $cle = collect(['ordonnanceur', 'file'])->first(fn (string $c) => isset($vus[$c]) && ! Temoin::vivant($c));

        if (! $cle) {
            return null;
        }

        $depuis = $vus[$cle]->locale('fr')->diffForHumans(syntax: true);

        return [
            'cle'          => $cle,
            'gravite'      => 'urgent',
            'compte'       => null,
            'titre'        => $cle === 'file' ? 'Les e-mails ne partent plus' : 'Les tâches automatiques sont arrêtées',
            'detail'       => ($cle === 'file'
                ? "L’envoi ne répond plus depuis {$depuis}. Les messages attendent et partiront à la reprise."
                : "Plus rien depuis {$depuis} : ni relecture des paiements, ni sauvegarde, ni annulation des demandes sans réponse.")
                .' Chez Railway, redémarrez le service Ma-Villa.',
            'lien'         => null,
            'libelle_lien' => '',
        ];
    }

    /** La file a renoncé après plusieurs essais. Les messages sont gardés, et se renvoient. */
    private function messagesNonPartis(): ?array
    {
        $compte = MessagesNonPartisController::recents()->count();

        if ($compte === 0) {
            return null;
        }

        return [
            'cle'          => 'messages_non_partis',
            'gravite'      => 'urgent',
            'compte'       => $compte,
            'titre'        => $compte === 1 ? 'Un message n’est pas parti' : "{$compte} messages ne sont pas partis",
            'detail'       => 'Un client ou un propriétaire n’a pas reçu un e-mail. Essayez d’abord l’envoi, puis renvoyez.',
            'lien'         => '/admin/courriel',
            'libelle_lien' => 'Essayer l’envoi',
            'geste'        => [
                'url'          => '/admin/messages/renvoyer',
                'libelle'      => 'Renvoyer',
                'confirmation' => 'Renvoyer ces messages maintenant ? Les liens de mot de passe et de vérification, périmés, ne repartiront pas.',
            ],
        ];
    }

    /** En production seulement : un poste de développement n'a rien à sauvegarder. */
    private function sauvegarde(): ?array
    {
        $reglee = Sauvegarde::reglee();

        if (! app()->isProduction() || ($reglee && Temoin::vivant('sauvegarde'))) {
            return null;
        }

        $derniere = Temoin::find('sauvegarde')?->le;

        return [
            'cle'          => 'sauvegarde',
            'gravite'      => $reglee ? 'urgent' : 'action',
            'compte'       => null,
            'titre'        => $reglee ? 'La base n’est plus sauvegardée' : 'La base n’est pas encore sauvegardée',
            'detail'       => ! $reglee
                ? 'Une fausse manœuvre effacerait les réservations, les reçus et les comptes. Il reste à créer l’espace de sauvegarde chez Cloudflare.'
                : ($derniere
                    ? 'La dernière copie date de '.$derniere->locale('fr')->diffForHumans(syntax: true).', alors qu’il en faut une par jour.'
                    : 'Le réglage est fait, mais aucune copie n’est encore arrivée.'),
            'lien'         => null,
            'libelle_lien' => '',
        ];
    }

    /** Payées puis annulées : l'acheteur attend son argent, et rien d'autre ne le dit. */
    private function commandesARembourser(): ?array
    {
        $compte = Commande::where('statut', 'annulee')
            ->where('statut_paiement', 'reussi')
            ->whereNull('remboursee_le')
            ->count();

        if ($compte === 0) {
            return null;
        }

        return [
            'cle'          => 'commandes_a_rembourser',
            'gravite'      => 'urgent',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? 'Une commande annulée a été payée'
                : "{$compte} commandes annulées ont été payées",
            'detail'       => "L'acheteur a réglé une commande qui n'existe plus : il faut le rembourser.",
            'lien'         => '/admin/commandes?statut=annulee',
            'libelle_lien' => 'Rembourser',
        ];
    }

    private function commandesImpayees(): ?array
    {
        $compte = Commande::where('mode_paiement', 'en_ligne')
            ->where('statut_paiement', '!=', 'reussi')
            ->where('statut', '!=', 'annulee')
            ->count();

        if ($compte === 0) {
            return null;
        }

        return [
            'cle'          => 'commandes_impayees',
            'gravite'      => 'action',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? "Une commande n'est pas réglée"
                : "{$compte} commandes ne sont pas réglées",
            // Le stock est le vrai coût : il est retenu dès la commande.
            'detail'       => "L'exemplaire est retenu et ne peut pas être vendu à un autre.",
            'lien'         => '/admin/commandes',
            'libelle_lien' => 'Traiter',
        ];
    }

    private function commandesAExpedier(): ?array
    {
        $compte = Commande::where('statut', 'confirmee')->count();

        if ($compte === 0) {
            return null;
        }

        return [
            'cle'          => 'commandes_expedier',
            'gravite'      => 'action',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? "Une commande attend d'être expédiée"
                : "{$compte} commandes attendent d'être expédiées",
            'detail'       => "Payées ou à régler à la livraison : dans les deux cas, l'acheteur attend.",
            'lien'         => '/admin/commandes',
            'libelle_lien' => 'Expédier',
        ];
    }

    /**
     * Les avis sévères récents.
     *
     * Il n'existe pas de signalement dans le produit — personne ne peut
     * dénoncer un avis. La note basse et récente est ce qui s'en approche le
     * plus : c'est là que se trouvent l'injure, le règlement de compte, et
     * aussi le vrai problème qu'il faut connaître avant le propriétaire.
     */
    private function avisSeveres(): ?array
    {
        $depuis = now()->subDays(self::AVIS_FENETRE_JOURS);
        $compte = Avis::where('note', '<=', 2)->where('created_at', '>=', $depuis)->count();

        if ($compte === 0) {
            return null;
        }

        return [
            'cle'          => 'avis',
            'gravite'      => 'calme',
            'compte'       => $compte,
            'titre'        => $compte === 1
                ? 'Un avis sévère a été publié'
                : "{$compte} avis sévères ont été publiés",
            'detail'       => "Une ou deux étoiles ces quinze derniers jours. À lire avant que le propriétaire n'appelle.",
            'lien'         => '/admin/avis',
            'libelle_lien' => 'Lire',
        ];
    }

    /**
     * L'état déclaré des trois sondes — sans les lancer.
     *
     * On ne teste rien ici : on lit la configuration. Une clé absente est une
     * panne certaine et gratuite à constater ; une clé présente ne prouve
     * rien, et c'est la sonde qui tranche. La ligne renvoie donc vers elle
     * plutôt que de prétendre conclure.
     */
    private function sondes(): array
    {
        $lignes = [];

        $paydunya = config('paiement.paydunya');
        $clesPaiement = filled($paydunya['cle_maitre'] ?? null)
            && filled($paydunya['cle_privee'] ?? null)
            && filled($paydunya['token'] ?? null);

        if (config('paiement.actif') && ! $clesPaiement) {
            $lignes[] = [
                'cle'          => 'sonde_paiement',
                'gravite'      => 'urgent',
                'compte'       => null,
                'titre'        => 'Le paiement est ouvert sans clés PayDunya',
                'detail'       => 'Chaque tentative de règlement échoue, et le client croit que sa banque refuse.',
                'lien'         => '/admin/paiement',
                'libelle_lien' => 'Sonder',
            ];
        }

        if (config('push.actif') && ! filled(config('push.vapid.privee'))) {
            $lignes[] = [
                'cle'          => 'sonde_notifications',
                'gravite'      => 'action',
                'compte'       => null,
                'titre'        => 'Les notifications sont activées sans clés VAPID',
                'detail'       => "Rien n'est envoyé. Les abonnements continuent pourtant de s'enregistrer.",
                'lien'         => '/admin/notifications',
                'libelle_lien' => 'Sonder',
            ];
        }

        return $lignes;
    }

    /* ══ L'argent détenu ══════════════════════════════════════════ */

    /**
     * Ce que la plateforme détient pour autrui.
     *
     * `non_versable` est le chiffre qui dit qu'une situation est intenable :
     * de l'argent encaissé, exigible, et qu'aucun automatisme ne peut rendre
     * parce que le déboursement n'est pas ouvert. Encaisser et reverser sont
     * les deux moitiés d'une même promesse ; tenir la première sans la seconde
     * se voit ici, et nulle part ailleurs.
     */
    private function fonds(): array
    {
        $exigible = (float) Paiement::query()->exigible()->sum('montant_proprietaire');
        $aVenir   = (float) Paiement::query()->aVenir()->sum('montant_proprietaire');
        $retenu   = (float) Paiement::query()->retenuFauteDeSolde()->sum('montant_proprietaire');
        // Une annulation demandée et pas encore tranchée : l'argent est chez nous,
        // sans qu'on sache à qui il revient.
        $enDecision = (float) Paiement::query()->enDecision()->sum('montant_proprietaire');
        $automatique = (bool) config('paiement.reversement.automatique');

        return [
            'exigible'     => $exigible,
            'a_venir'      => $aVenir,
            'retenu'       => $retenu,
            'en_decision'  => $enDecision,
            'detenus'      => $exigible + $aVenir + $retenu + $enDecision,
            'non_versable' => $automatique ? 0.0 : $exigible,
            'automatique'  => $automatique,
        ];
    }
}
