<?php

namespace App\Services;

use App\Models\Commande;
use App\Models\Paiement;
use App\Models\Reservation;
use App\Models\TentativeDePaiement;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Ce que PayDunya dit d'une facture, appliqué une seule fois.
 *
 * Seule voie par laquelle un règlement en ligne devient « reçu », pour une réservation comme
 * pour une commande. La notification, l'écran d'attente et le rapprochement automatique y
 * passent tous les trois, souvent dans la même seconde.
 */
class ReglementEnLigne
{
    /** Une facture plus récente se repropose telle quelle plutôt que d'en ouvrir une autre. */
    private const MINUTES_DE_REPRISE = 10;

    public function __construct(
        private readonly PayDunya $paydunya,
        private readonly Push $push,
    ) {
    }

    /**
     * Redemande l'issue des factures encore ouvertes.
     *
     * @return bool Faux si PayDunya n'a pas répondu : ne rien savoir n'est pas « non payé ».
     */
    public function relire(Paiement|Commande $du): bool
    {
        $repondu = true;

        // Les trois dernières : un client attend au bout, et le rapprochement relit les autres.
        foreach ($du->tentatives()->vivante()->latest('id')->limit(3)->get() as $tentative) {
            $repondu = $this->regler($tentative) !== null && $repondu;
        }

        return $repondu;
    }

    /** @return array<string, mixed>|null Les liens déjà donnés pour la même demande. */
    public function aReproposer(Paiement|Commande $du, string $methode, string $telephone): ?array
    {
        return $du->tentatives()
            ->where('statut', 'en_attente')
            ->where('methode', $methode)
            ->where('telephone_payeur', $telephone)
            ->where('created_at', '>=', now()->subMinutes(self::MINUTES_DE_REPRISE))
            ->whereNotNull('liens')
            ->latest('id')
            ->first()?->liens;
    }

    /** Inscrit une facture neuve. Les précédentes restent payables, donc suivies. */
    public function ouvrir(Paiement|Commande $du, string $jeton, string $methode, string $telephone, int $montant): TentativeDePaiement
    {
        $du->tentatives()->where('statut', 'en_attente')->update(['statut' => 'remplacee']);

        return $du->tentatives()->create([
            'token_paydunya'   => $jeton,
            'methode'          => $methode,
            'telephone_payeur' => $telephone,
            'montant'          => $montant,
        ]);
    }

    /**
     * Demande l'issue à PayDunya et l'applique.
     *
     * @return string|null Le statut brut du prestataire, ou null s'il n'a pas répondu.
     */
    public function regler(TentativeDePaiement $tentative): ?string
    {
        $verifie = $this->paydunya->statutFacture($tentative->token_paydunya);
        $tentative->update(['verifiee_le' => now()]);

        if ($verifie === null) {
            return null;
        }

        $issue = match ($verifie['statut']) {
            'completed' => 'reussi',
            'cancelled', 'failed' => 'echoue',
            default => null,
        };

        // Le montant encaissé doit être celui de cette facture. Un écart, ou un montant
        // absent, ne confirme rien : l'argent est là, une personne doit regarder.
        if ($issue === 'reussi' && (int) round((float) $verifie['montant']) !== $tentative->montant) {
            $issue = 'ecart';
        }

        if ($issue === null || $issue === $tentative->statut) {
            return $verifie['statut'];
        }

        $sejourPaye = DB::transaction(fn () => $this->appliquer($tentative, $issue, $verifie['brut']));

        // Après la transaction, pour qu'un service de poussée lent ne la tienne pas ouverte.
        if ($sejourPaye) {
            $this->prevenir($sejourPaye);
        }

        return $verifie['statut'];
    }

    /**
     * Relit sous verrou, puis écrit. Deux appels simultanés passent l'un après l'autre, et le
     * second n'a plus rien à faire.
     *
     * @param  array<string, mixed>  $brut
     * @return Paiement|null Le séjour que cet appel vient de confirmer.
     */
    private function appliquer(TentativeDePaiement $tentative, string $issue, array $brut): ?Paiement
    {
        $du = $tentative->payable()->lockForUpdate()->first();
        $tentative->refresh();

        if (! $du || $tentative->statut === 'reussi' || $tentative->statut === $issue) {
            return null;
        }

        $dejaRegle = $du instanceof Paiement ? $du->estRegle() : $du->statut_paiement === 'reussi';

        $tentative->update([
            'statut'              => $issue,
            'en_double'           => $issue === 'reussi' && $dejaRegle,
            'reponse_prestataire' => $brut,
        ]);

        if ($issue === 'ecart' || ($issue === 'reussi' && $dejaRegle)) {
            Log::error($issue === 'ecart' ? 'Montant encaissé différent du montant attendu' : 'Payé deux fois', [
                'tentative' => $tentative->id,
                'attendu'   => $tentative->montant,
                'recu'      => $brut['invoice']['total_amount'] ?? null,
            ]);

            return null;
        }

        if ($issue === 'echoue') {
            // Une ancienne facture annulée ne dit rien de celle que le client est en train de payer.
            if (! $dejaRegle && $du->token_paydunya === $tentative->token_paydunya) {
                $du->update([
                    $du instanceof Paiement ? 'statut' : 'statut_paiement' => 'echoue',
                    'reponse_prestataire' => $brut,
                ]);
            }

            return null;
        }

        return $du instanceof Paiement
            ? $this->solderLeSejour($du, $tentative, $brut)
            : $this->solderLaCommande($du, $tentative, $brut);
    }

    /** @param array<string, mixed> $brut */
    private function solderLeSejour(Paiement $paiement, TentativeDePaiement $tentative, array $brut): ?Paiement
    {
        // Le prix a changé entre deux factures : les parts se calculent sur ce qui est reçu.
        if ((int) round((float) $paiement->montant) !== $tentative->montant) {
            $villa = $paiement->reservation->logement->villa;
            $paiement->appliquerRepartition(
                Commission::pour($tentative->montant, $villa->passeParLesAssocies() ? $villa->majoration : null),
                $villa->circuit,
            );
        }

        $paiement->update([
            'statut'              => 'reussi',
            // Le moyen, le numéro et la facture qui ont vraiment payé, pas les derniers essayés.
            'methode'             => $tentative->methode ?? $paiement->methode,
            'telephone_payeur'    => $tentative->telephone_payeur ?? $paiement->telephone_payeur,
            'token_paydunya'      => $tentative->token_paydunya,
            'reponse_prestataire' => $brut,
            'paye_le'             => now(),
        ]);

        $reservation = Reservation::lockForUpdate()->find($paiement->reservation_id);

        // Payé après l'annulation : l'argent est là, mais les dates ont été rendues au
        // calendrier et peut-être revendues. La réservation reste annulée et passe dans la
        // file des remboursements, où l'exploitant décide.
        if ($reservation->statut === 'annulee') {
            $reservation->update([
                'annulation_demandee_le' => now(),
                'annulation_motif'       => 'Paiement reçu après l’annulation : à rendre au client.',
            ]);
            Log::warning('Paiement abouti sur une réservation annulée', ['paiement' => $paiement->id]);

            return null;
        }

        // Un paiement abouti confirme la réservation sans intervention du propriétaire : le
        // client a payé, la place lui est due.
        $reservation->update(['statut' => 'confirmee']);

        return $paiement;
    }

    /** @param array<string, mixed> $brut */
    private function solderLaCommande(Commande $commande, TentativeDePaiement $tentative, array $brut): null
    {
        // Payée après l'annulation : la pièce, remise en vente, a pu partir chez quelqu'un
        // d'autre. La commande reste annulée, l'argent est inscrit pour être rendu.
        $tardive = $commande->statut === 'annulee';

        if ($tardive) {
            Log::warning('Commande payée après son annulation : à rembourser', ['commande' => $commande->id]);
        }

        $commande->update([
            'statut_paiement'     => 'reussi',
            'paye_le'             => now(),
            'token_paydunya'      => $tentative->token_paydunya,
            'reponse_prestataire' => $brut,
            'statut'              => $tardive ? $commande->statut : 'confirmee',
        ]);

        return null;
    }

    /** Le propriétaire prépare la venue ; les associés attendent leur part à chaque paiement. */
    private function prevenir(Paiement $paiement): void
    {
        $paiement->loadMissing('reservation.logement.villa.proprietaire');
        $villa = $paiement->reservation->logement->villa;

        $this->push->versUtilisateur($villa->proprietaire, [
            'titre'  => 'Réservation payée',
            'corps'  => $villa->nom.' — '.number_format((float) $paiement->montant, 0, ',', ' ').' FCFA encaissés',
            'url'    => '/dashboard/reservations',
            'groupe' => "reservation-{$paiement->reservation_id}",
        ]);

        if ($paiement->circuit !== 'associe') {
            return;
        }

        $paiement->refresh();
        foreach (User::where('role', 'admin')->get() as $admin) {
            $this->push->versUtilisateur($admin, [
                'titre'  => 'À transmettre aux associés',
                'corps'  => $villa->nom.' — '.number_format($paiement->aTransmettre(), 0, ',', ' ').' FCFA',
                'url'    => '/admin/reservations',
                'groupe' => "transmission-{$paiement->id}",
            ]);
        }
    }
}
