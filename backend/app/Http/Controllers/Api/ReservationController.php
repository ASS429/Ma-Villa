<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ReservationRequest;
use App\Models\Logement;
use App\Models\Reservation;
use App\Models\Tarif;
use App\Models\User;
use App\Notifications\NouvelleReservation;
use App\Notifications\ReservationMiseAJour;
use App\Services\PrixSejour;
use App\Services\Push;
use App\Services\ReservationsSuspendues;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ReservationController extends Controller
{
    public const DEMANDES_OUVERTES_MAX = 5;

    public function __construct(private readonly Push $push)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        // Le paiement fait partie de la liste : sans lui, le client ne sait pas
        // ce qui lui reste à régler, et n'a aucun chemin de retour vers le
        // tunnel une fois la page de la villa quittée.
        //
        // Colonnes choisies une par une : le jeton du prestataire et la
        // répartition de commission n'ont rien à faire dans une liste.
        $paiement = 'paiement:id,reservation_id,statut,reference,montant,paye_le,solde,hors_ligne';

        // Le client n'est chargé que par colonnes : son téléphone n'apparaît
        // qu'une fois la réservation confirmée, via `revelerLesCoordonnees()`.
        $client = 'client:id,name,email';
        $couverture = $this->couverture();

        $reservations = $user->role === 'proprietaire'
            ? Reservation::whereHas('logement.villa', fn($q) => $q->where('user_id', $user->id))
                ->with(['logement.villa', 'tarif', $client, $paiement, ...$couverture])->get()
            : $user->reservations()->with(['logement.villa', 'tarif', $paiement, ...$couverture])->get();

        $reservations->each(function (Reservation $r) use ($user) {
            $this->revelerLesCoordonnees($r, $user);
            // Pour savoir, sans dire combien nous prenons, si « Régler » se
            // fait en ligne ou auprès de l'équipe.
            $r->logement?->villa?->append('encaisse_par_la_plateforme');
        });

        return response()->json($reservations);
    }

    public function store(ReservationRequest $request): JsonResponse
    {
        // Avant toute lecture : une demande refusée pour suspension ne doit
        // pas dépendre de la validité du logement ou des dates.
        if ($refus = ReservationsSuspendues::refus()) {
            return $refus;
        }

        // Chaque demande sans réponse retient des dates. Un client compare
        // souvent plusieurs logements à la fois ; au-delà de cinq demandes
        // ouvertes, il ne compare plus, il bloque des calendriers.
        $ouvertes = $request->user()->reservations()->where('statut', 'en_attente')->count();
        if ($ouvertes >= self::DEMANDES_OUVERTES_MAX) {
            return response()->json([
                'message' => 'Vous avez déjà '.self::DEMANDES_OUVERTES_MAX.' demandes en attente de réponse. '
                           .'Attendez une réponse, ou annulez-en une.',
            ], 422);
        }

        $logement = Logement::findOrFail($request->logement_id);
        $tarif = Tarif::findOrFail($request->tarif_id);

        // Les annonces des associés se réservent auprès de l'équipe, même
        // quand la réservation en ligne est ouverte pour les autres.
        if ($refus = ReservationsSuspendues::refus($logement->villa)) {
            return $refus;
        }

        // Une annonce en brouillon, en attente, refusée ou retirée n'est pas
        // à vendre : la fiche publique la cache, la réservation aussi.
        if (! $logement->disponible || $logement->villa?->statut !== 'validee') {
            return response()->json(['message' => 'Ce logement n\'est plus proposé à la réservation.'], 409);
        }

        if ($request->nb_personnes > $logement->capacite) {
            return response()->json([
                'message' => "Ce logement accueille au maximum {$logement->capacite} personnes.",
            ], 422);
        }

        // Nuits ou jours selon la formule, et le prix de la semaine ou du mois
        // dès qu'il est plus avantageux : voir `PrixSejour`.
        $prix = PrixSejour::pour($tarif, $request->date_debut, $request->date_fin);

        if ($tarif->type_tarif === 'nuitee' && $prix['unites'] < $logement->nuits_minimum) {
            return response()->json([
                'message' => "Ce logement se réserve pour {$logement->nuits_minimum} nuits au moins.",
                'errors'  => ['date_fin' => ["Ce logement se réserve pour {$logement->nuits_minimum} nuits au moins."]],
            ], 422);
        }

        $montant = $prix['montant'];

        // Vérifier puis créer sans verrou laisse passer deux demandes simultanées
        // sur les mêmes dates : chacune constate un créneau libre avant que
        // l'autre n'ait écrit. Sur une place de marché cela vend deux fois la
        // même nuit, et c'est le propriétaire qui l'apprend à l'arrivée des
        // clients. Le verrou porte sur la ligne du logement : deux demandes
        // concurrentes sur le même logement s'exécutent l'une après l'autre,
        // celles qui visent d'autres logements ne s'attendent pas.
        $resultat = DB::transaction(function () use ($request, $logement, $tarif, $montant) {
            Logement::whereKey($logement->id)->lockForUpdate()->first();

            // Même règle de chevauchement que la recherche par dates : une villa
            // présentée comme libre doit rester réservable.
            $conflit = Reservation::where('logement_id', $logement->id)
                ->bloquante()
                ->chevauchant($request->date_debut, $request->date_fin, $tarif->type_tarif === 'nuitee')
                ->exists();

            if ($conflit) {
                return ['message' => 'Ce logement est déjà réservé pour ces dates.', 'code' => 409];
            }

            $bloque = $logement->disponibilites()
                ->where('disponible', false)
                ->where('date_debut', '<=', $request->date_fin)
                ->where('date_fin', '>=', $request->date_debut)
                ->exists();

            if ($bloque) {
                return ['message' => 'Ce logement n\'est pas disponible sur cette période.', 'code' => 409];
            }

            return ['reservation' => $request->user()->reservations()->create([
                'logement_id'   => $logement->id,
                'tarif_id'      => $tarif->id,
                'date_debut'    => $request->date_debut,
                'date_fin'      => $request->date_fin,
                'nb_personnes'  => $request->nb_personnes,
                'montant_total' => $montant,
            ])];
        });

        if (isset($resultat['code'])) {
            return response()->json(['message' => $resultat['message']], $resultat['code']);
        }

        $reservation = $resultat['reservation'];
        $reservation->load(['logement.villa.proprietaire', 'tarif', 'client']);

        $proprietaire = $reservation->logement->villa->proprietaire;

        $this->notifier($proprietaire, new NouvelleReservation($reservation));

        // La poussée double l'email, elle ne le remplace pas : un propriétaire
        // qui n'a pas autorisé les notifications, ou dont l'abonnement a
        // expiré, doit apprendre la demande malgré tout.
        $this->push->versUtilisateur($proprietaire, [
            'titre' => 'Nouvelle demande de réservation',
            'corps' => "{$reservation->client->name} — {$reservation->logement->villa->nom}, "
                .'du '.$this->jour($reservation->date_debut).' au '.$this->jour($reservation->date_fin),
            'url' => '/dashboard/reservations',
            'groupe' => "reservation-{$reservation->id}",
        ]);

        // L'administration aussi : certains comptes ne sont ouverts par
        // personne (Clé d'Or, tenu par un associé), et une demande sans
        // réponse s'annule seule au bout du délai. La console peut confirmer.
        foreach (User::where('role', 'admin')->get() as $admin) {
            $this->push->versUtilisateur($admin, [
                'titre' => 'Demande de réservation',
                'corps' => "{$reservation->logement->villa->nom} — du "
                    .$this->jour($reservation->date_debut).' au '.$this->jour($reservation->date_fin),
                'url' => '/admin/reservations',
                'groupe' => "reservation-{$reservation->id}",
            ]);
        }

        // La réponse va au client : le numéro de la villa n'y figure qu'une
        // fois le séjour engagé, et les coordonnées personnelles du
        // propriétaire jamais — elles voyageaient avec la relation chargée
        // pour la notification.
        $this->revelerLesCoordonnees($reservation, $request->user());
        $reservation->logement->villa->unsetRelation('proprietaire');

        return response()->json($reservation, 201);
    }

    /**
     * Une photo par logement, la première : l'espace personnel et la
     * conversation montrent où l'on va, pas seulement son nom. La limite vaut
     * par villa (Laravel 11+).
     */
    private function couverture(): array
    {
        return ['logement.villa.photos' => fn ($q) => $q->select(['id', 'photoable_id', 'photoable_type', 'url', 'alt', 'ordre'])->limit(1)];
    }

    public function show(Request $request, Reservation $reservation): JsonResponse
    {
        // Sans cette vérification, n'importe quel compte connecté lisait la
        // réservation de n'importe qui en incrémentant l'identifiant.
        $this->authorize('view', $reservation);

        $reservation->load(['logement.villa', 'tarif', 'paiement', 'client:id,name,email,phone', ...$this->couverture()]);
        $this->revelerLesCoordonnees($reservation, $request->user());
        $reservation->logement->villa->append('encaisse_par_la_plateforme');

        return response()->json($reservation);
    }

    /**
     * Les coordonnees n'apparaissent qu'une fois le sejour engage.
     *
     * Retirer le numero de la fiche publique ne suffisait pas : ouvrir une
     * demande de reservation ne coute rien et ne se paie pas. Il aurait suffi
     * d'en creer une, de lire `logement.villa.telephone` dans la reponse, puis
     * d'annuler -- et tout le benefice de la mesure disparaissait.
     *
     * Le seuil est donc l'engagement reel : reservation **confirmee** par le
     * proprietaire, ou paiement abouti. Avant cela, la messagerie suffit a tout
     * ce qui doit etre demande ; apres, les deux parties doivent pouvoir se
     * joindre -- un retard d'avion ne se regle pas par ecrit.
     *
     * Le proprietaire et l'admin ne sont jamais concernes : le numero de la
     * villa est le leur, ou celui qu'ils moderent.
     */
    private function revelerLesCoordonnees(Reservation $reservation, ?User $user): void
    {
        $villa = $reservation->logement?->villa;
        if (! $villa) {
            return;
        }

        $sienneOuModeree = $user !== null
            && ($user->id === $villa->user_id || $user->role === 'admin');

        $engagee = $reservation->statut === 'confirmee'
            || $reservation->paiement?->statut === 'reussi';

        if (! $sienneOuModeree && ! $engagee) {
            $villa->makeHidden('telephone');
        }

        // Symetrique cote proprietaire : il n'a pas a disposer du numero d'un
        // client dont il n'a pas encore accepte la demande.
        if (! $engagee) {
            $reservation->client?->makeHidden('phone');
        }
    }

    public function updateStatut(Request $request, Reservation $reservation): JsonResponse
    {
        $request->validate([
            'statut' => 'required|in:confirmee,annulee',
            'motif'  => 'sometimes|nullable|string|max:500',
        ]);
        $this->authorize('update', $reservation);

        // Un client ne peut qu'annuler, pas confirmer
        if ($request->user()->role === 'client' && $request->statut !== 'annulee') {
            return response()->json(['message' => 'Non autorisé.'], 403);
        }

        // Une annulation est définitive : ses dates ont été rendues au
        // calendrier, et un remboursement a pu suivre. La reconfirmer rendait
        // de nouveau exigible la part d'un propriétaire déjà remboursée.
        if ($reservation->statut === 'annulee') {
            return response()->json(['message' => 'Cette réservation est annulée : elle ne se rouvre pas.'], 409);
        }

        if ($reservation->statut === $request->statut) {
            return response()->json(['message' => 'La réservation est déjà dans cet état.'], 409);
        }

        /*
         * Un client ne peut plus annuler seul une réservation **payée**.
         *
         * Il le pouvait, à tout moment, y compris la veille de l'arrivée :
         * il attendait alors son argent sans qu'aucune règle ne dise combien,
         * l'exploitant découvrait l'annulation après coup, et le propriétaire
         * pouvait avoir été payé entre-temps.
         *
         * La demande n'est **pas** un statut : la réservation reste confirmée
         * et les dates restent bloquées jusqu'à la décision. Les libérer tout
         * de suite laisserait un second client réserver un séjour qu'on n'a
         * pas encore décidé d'annuler.
         *
         * Rien ne change quand rien n'a été encaissé : il n'y a alors aucun
         * argent à rendre, donc aucune décision à prendre.
         */
        $estClient = $request->user()->id === $reservation->user_id
            && $request->user()->role !== 'admin';

        $aPaye = $reservation->loadMissing('paiement')->paiement?->statut === 'reussi';

        if ($estClient && $request->statut === 'annulee' && $aPaye) {
            if ($reservation->annulation_demandee_le !== null) {
                return response()->json([
                    'message' => 'Votre demande est déjà enregistrée. Nous revenons vers vous.',
                ], 422);
            }

            $reservation->update([
                'annulation_demandee_le' => now(),
                'annulation_motif' => $request->input('motif'),
            ]);

            return response()->json([
                'message' => "Votre demande d'annulation est enregistrée. "
                           . 'Le remboursement se traite avec nous : nous revenons vers vous.',
                'reservation' => $reservation->fresh(),
            ]);
        }

        $reservation->update(['statut' => $request->statut]);

        // Le propriétaire ou l'équipe annule un séjour déjà payé : l'argent est chez nous,
        // et cette réservation sort du reversement. Sans cette ligne, plus aucun écran ne
        // disait qu'il fallait le rendre.
        if ($request->statut === 'annulee' && $aPaye && $reservation->annulation_demandee_le === null) {
            $reservation->update([
                'annulation_demandee_le' => now(),
                'annulation_motif' => $request->input('motif') ?: 'Annulée par '.($request->user()->role === 'admin' ? 'l’équipe' : 'le propriétaire').', après paiement.',
            ]);
        }

        // Le client doit apprendre la décision autrement qu'en rouvrant le site.
        // Inutile de se notifier soi-même quand c'est lui qui annule.
        if ($request->user()->id !== $reservation->user_id) {
            $client = $reservation->loadMissing('client')->client;

            $this->notifier($client, new ReservationMiseAJour($reservation));

            $confirmee = $request->statut === 'confirmee';
            $reservation->loadMissing('logement.villa');

            $this->push->versUtilisateur($client, [
                'titre' => $confirmee ? 'Réservation confirmée' : 'Réservation annulée',
                'corps' => $reservation->logement->villa->nom.' — '
                    .($confirmee
                        ? 'du '.$this->jour($reservation->date_debut).' au '.$this->jour($reservation->date_fin)
                        : 'le propriétaire n\'a pas pu donner suite'),
                'url' => '/dashboard/reservations',
                'groupe' => "reservation-{$reservation->id}",
            ]);
        }

        // Un refus ne donne pas au propriétaire le numéro du client.
        $this->revelerLesCoordonnees($reservation, $request->user());

        return response()->json($reservation);
    }

    /** Date au format court, pour tenir dans une notification système. */
    private function jour(mixed $date): string
    {
        return \Illuminate\Support\Carbon::parse((string) $date)->format('d/m');
    }

    /**
     * Un envoi d'email qui échoue ne doit jamais faire échouer la réservation
     * elle-même : la donnée métier est déjà enregistrée.
     */
    private function notifier(?object $destinataire, object $notification): void
    {
        // Un client sans compte n'est pas enregistré : une notification en file ne
        // saurait pas le retrouver. L'équipe le joint par son numéro.
        if (! $destinataire || ! $destinataire->exists) {
            return;
        }

        try {
            $destinataire->notify($notification);
        } catch (\Throwable $e) {
            Log::error('Notification non envoyée', [
                'notification' => $notification::class,
                'destinataire' => $destinataire->id ?? null,
                'erreur' => $e->getMessage(),
            ]);
        }
    }
}
