<?php

namespace Tests\Feature;

use App\Models\Commande;
use App\Models\Logement;
use App\Models\Oeuvre;
use App\Models\Paiement;
use App\Models\Reservation;
use App\Models\Tarif;
use App\Models\TentativeDePaiement;
use App\Models\User;
use App\Models\Villa;
use App\Services\Push;
use App\Services\ReglementEnLigne;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Un client recommence : autre moyen, autre numéro, application fermée trop tôt. Chaque
 * facture ouverte reste payable, et aucune ne doit se perdre.
 */
class TentativesDePaiementTest extends TestCase
{
    use RefreshDatabase;

    private const MONTANT = 200000;

    private User $client;

    private User $admin;

    /** Ce que PayDunya répondra pour chaque facture ; `null` : il ne répond pas. */
    private array $issues = [];

    private int $factures = 0;

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'paiement.actif' => true, 'boutique.actif' => true,
            'paiement.paydunya.cle_maitre' => 'maitre', 'paiement.paydunya.cle_privee' => 'privee',
            'paiement.paydunya.cle_publique' => 'publique', 'paiement.paydunya.token' => 'jeton',
            'reservations.delai_reponse_heures' => 24,
        ]);
        $this->client = User::factory()->client()->create();
        $this->admin = User::factory()->admin()->create();

        Http::fake(function (Request $requete) {
            if (str_contains($requete->url(), 'checkout-invoice/create')) {
                $jeton = 'F'.(++$this->factures);

                return Http::response(['response_code' => '00', 'response_text' => "https://paydunya.test/{$jeton}", 'token' => $jeton]);
            }

            if (str_contains($requete->url(), 'softpay')) {
                return Http::response(['success' => true, 'url' => "https://wave.test/F{$this->factures}"]);
            }

            $jeton = basename($requete->url());
            $issue = array_key_exists($jeton, $this->issues) ? $this->issues[$jeton] : 'pending';
            if ($issue === null) {
                throw new ConnectionException('PayDunya ne répond pas');
            }

            return Http::response(is_array($issue) ? $issue : [
                'response_code' => '00', 'status' => $issue,
                'invoice' => ['token' => $jeton, 'total_amount' => self::MONTANT],
            ]);
        });
    }

    private function reservation(int $ageHeures = 0): Reservation
    {
        $logement = Logement::create([
            'villa_id' => Villa::factory()->validee()->create()->id, 'nom' => 'Suite',
            'type' => 'villa_entiere', 'capacite' => 6, 'disponible' => true,
        ]);
        $tarif = Tarif::create([
            'logement_id' => $logement->id, 'type_tarif' => 'nuitee',
            'prix' => self::MONTANT, 'avec_clim' => false, 'avec_buffet' => false,
        ]);
        $reservation = Reservation::create([
            'user_id' => $this->client->id, 'logement_id' => $logement->id, 'tarif_id' => $tarif->id,
            'date_debut' => now()->addDays(5)->toDateString(), 'date_fin' => now()->addDays(6)->toDateString(),
            'nb_personnes' => 2, 'montant_total' => self::MONTANT, 'statut' => 'en_attente',
        ]);
        DB::table('reservations')->where('id', $reservation->id)->update(['created_at' => now()->subHours($ageHeures)]);

        return $reservation->refresh();
    }

    private function commande(): Commande
    {
        $oeuvre = Oeuvre::create([
            'titre' => 'Teranga', 'artiste' => 'Awa Diop', 'categorie' => 'tableaux',
            'prix' => self::MONTANT, 'stock' => 1, 'statut' => 'publiee',
        ]);
        config(['boutique.livraison.zones' => ['retrait' => ['nom' => 'Retrait', 'frais' => 0, 'delai' => 'RDV']]]);
        $this->actingAs($this->client, 'sanctum')->postJson('/api/commandes', [
            'oeuvre_id' => $oeuvre->id, 'zone_livraison' => 'retrait', 'mode_paiement' => 'en_ligne',
            'destinataire' => 'Fatou Ndiaye', 'telephone' => '+221 77 000 00 00', 'adresse' => 'Mermoz', 'ville' => 'Dakar',
        ])->assertSuccessful();

        return Commande::latest('id')->first();
    }

    private function payer(Reservation $reservation, string $telephone = '770000001')
    {
        return $this->actingAs($this->client, 'sanctum')
            ->postJson("/api/reservations/{$reservation->id}/paiement", ['methode' => 'wave', 'telephone' => $telephone]);
    }

    private function notifier(string $jeton)
    {
        return $this->postJson('/api/paiements/ipn', ['data' => [
            'hash' => hash('sha512', 'maitre'), 'invoice' => ['token' => $jeton],
        ]])->assertOk();
    }

    /* ── Aucune facture ne se perd ───────────────────────────────── */

    public function test_payer_la_premiere_facture_apres_en_avoir_ouvert_une_seconde_confirme(): void
    {
        $reservation = $this->reservation();
        $this->payer($reservation, '770000001')->assertOk();
        $this->payer($reservation, '770000002')->assertOk();

        $this->issues['F1'] = 'completed';
        $this->notifier('F1');

        $paiement = $reservation->refresh()->paiement;
        $this->assertSame('confirmee', $reservation->statut);
        $this->assertSame('reussi', $paiement->statut);
        // C'est à ce numéro qu'on rendrait l'argent.
        $this->assertSame('770000001', $paiement->telephone_payeur);
        $this->assertSame('F1', $paiement->token_paydunya);
    }

    public function test_la_meme_demande_repropose_le_lien_deja_donne(): void
    {
        $reservation = $this->reservation();
        $premier = $this->payer($reservation)->assertOk()->json();

        $this->assertSame($premier, $this->payer($reservation)->assertOk()->json());
        $this->assertSame(1, $this->factures);

        // Passé dix minutes, le lien a pu expirer : une facture neuve.
        $this->travel(11)->minutes();
        $this->payer($reservation)->assertOk();
        $this->assertSame(2, $this->factures);
        $this->assertSame(['remplacee', 'en_attente'], TentativeDePaiement::orderBy('id')->pluck('statut')->all());
    }

    public function test_relancer_un_paiement_deja_abouti_le_constate_au_lieu_d_ouvrir_une_facture(): void
    {
        $reservation = $this->reservation();
        $this->payer($reservation)->assertOk();
        $this->issues['F1'] = 'completed';

        $this->payer($reservation, '770000002')->assertStatus(409);

        $this->assertSame(1, $this->factures);
        $this->assertSame('confirmee', $reservation->refresh()->statut);
    }

    public function test_une_ancienne_facture_annulee_ne_condamne_pas_celle_en_cours(): void
    {
        $reservation = $this->reservation();
        $this->payer($reservation, '770000001');
        $this->payer($reservation, '770000002');

        $this->issues['F1'] = 'cancelled';
        $this->notifier('F1');
        $this->assertSame('en_attente', $reservation->refresh()->paiement->statut);

        $this->issues['F2'] = 'cancelled';
        $this->notifier('F2');
        $this->assertSame('echoue', $reservation->refresh()->paiement->statut);
    }

    public function test_la_notification_d_une_commande_la_regle(): void
    {
        $commande = $this->commande();
        $this->actingAs($this->client, 'sanctum')
            ->postJson("/api/commandes/{$commande->id}/paiement", ['methode' => 'wave', 'telephone' => '770000001'])->assertOk();

        $this->issues['F1'] = 'completed';
        $this->notifier('F1');

        $this->assertSame('reussi', $commande->refresh()->statut_paiement);
        $this->assertSame('confirmee', $commande->statut);
        $this->assertNotNull($commande->paye_le);
    }

    public function test_une_commande_payee_a_notre_insu_ne_s_annule_pas(): void
    {
        $commande = $this->commande();
        $this->actingAs($this->client, 'sanctum')
            ->postJson("/api/commandes/{$commande->id}/paiement", ['methode' => 'wave', 'telephone' => '770000001'])->assertOk();
        $this->issues['F1'] = 'completed';

        $this->actingAs($this->admin, 'sanctum')
            ->patchJson("/api/admin/commandes/{$commande->id}/statut", ['statut' => 'annulee'])->assertStatus(409);
        $this->actingAs($this->client, 'sanctum')
            ->patchJson("/api/commandes/{$commande->id}/annuler")->assertStatus(409);

        $this->assertSame('confirmee', $commande->refresh()->statut);
        $this->assertSame(0, (int) $commande->oeuvre->stock);
    }

    /* ── L'argent qu'on ne sait pas ranger ───────────────────────── */

    public function test_un_double_reglement_se_rend_depuis_ce_qui_attend(): void
    {
        $reservation = $this->reservation();
        $this->payer($reservation, '770000001');
        $this->payer($reservation, '770000002');
        $this->issues = ['F1' => 'completed', 'F2' => 'completed'];
        $this->notifier('F1');
        $payeLe = $reservation->refresh()->paiement->paye_le;
        $this->notifier('F2');

        // Le premier règlement reste le bon, le second est à rendre.
        $this->assertSame('F1', $reservation->refresh()->paiement->token_paydunya);
        $this->assertEquals($payeLe, $reservation->paiement->paye_le);

        $ligne = $this->ligne('Un client a payé deux fois');
        $this->assertSame('urgent', $ligne['gravite']);
        $this->assertSame(self::MONTANT, $ligne['montant']);
        $this->assertStringContainsString('770000002', $ligne['detail']);

        $this->actingAs($this->admin, 'sanctum')->postJson('/api'.$ligne['geste']['url'])->assertOk();
        $this->assertNull($this->ligne('Un client a payé deux fois'));
        $this->assertDatabaseHas('journal_admin', ['action' => 'paiement.double_rendu']);
        $this->actingAs($this->admin, 'sanctum')->postJson('/api'.$ligne['geste']['url'])->assertStatus(409);
        $this->actingAs($this->client, 'sanctum')->postJson('/api'.$ligne['geste']['url'])->assertForbidden();
    }

    public function test_un_montant_absent_ne_confirme_rien_et_se_signale(): void
    {
        $reservation = $this->reservation(ageHeures: 30);
        $this->payer($reservation)->assertOk();
        $this->issues['F1'] = ['response_code' => '00', 'status' => 'completed', 'invoice' => ['token' => 'F1']];
        $this->notifier('F1');

        $this->assertSame('en_attente', $reservation->refresh()->statut);
        $this->assertNotNull($this->ligne('Un paiement n’a pas le montant attendu'));

        // De l'argent est arrivé : la demande ne s'annule pas toute seule.
        $this->artisan('passetemps:annuler-demandes-sans-reponse')->assertSuccessful();
        $this->assertSame('en_attente', $reservation->refresh()->statut);
    }

    /** @return array<string, mixed>|null */
    private function ligne(string $titre): ?array
    {
        return collect($this->actingAs($this->admin, 'sanctum')->getJson('/api/admin/attentes')->assertOk()->json('lignes'))
            ->firstWhere('titre', $titre);
    }

    /* ── Une seule fois ──────────────────────────────────────────── */

    public function test_deux_lectures_simultanees_ne_previennent_qu_une_fois(): void
    {
        $reservation = $this->reservation();
        $this->payer($reservation)->assertOk();
        $this->issues['F1'] = 'completed';

        // Deux copies lues avant l'écriture, comme la notification et l'écran d'attente.
        $notification = TentativeDePaiement::first();
        $ecran = TentativeDePaiement::first();
        $this->mock(Push::class)->shouldReceive('versUtilisateur')->once();
        $reglement = app(ReglementEnLigne::class);

        $reglement->regler($notification);
        $payeLe = $reservation->refresh()->paiement->paye_le;
        $this->travel(1)->minutes();
        $reglement->regler($ecran);

        $this->assertEquals($payeLe, $reservation->refresh()->paiement->paye_le);
        $this->assertFalse($ecran->refresh()->en_double);
    }

    /* ── Le rapprochement automatique ────────────────────────────── */

    public function test_le_rapprochement_regle_sans_notification_ni_ecran(): void
    {
        $reservation = $this->reservation();
        $this->payer($reservation, '770000001');
        $this->payer($reservation, '770000002');
        $commande = $this->commande();
        $this->actingAs($this->client, 'sanctum')
            ->postJson("/api/commandes/{$commande->id}/paiement", ['methode' => 'wave', 'telephone' => '770000001'])->assertOk();

        // La facture remplacée, et la commande.
        $this->issues = ['F1' => 'completed', 'F3' => 'completed'];
        $this->travel(5)->minutes();
        $this->artisan('passetemps:rapprocher-les-paiements')->assertSuccessful();

        $this->assertSame('confirmee', $reservation->refresh()->statut);
        $this->assertSame('confirmee', $commande->refresh()->statut);
    }

    public function test_un_prestataire_muet_ne_change_rien(): void
    {
        $reservation = $this->reservation(ageHeures: 30);
        $this->payer($reservation)->assertOk();
        $this->issues['F1'] = null;

        $this->artisan('passetemps:rapprocher-les-paiements')->assertSuccessful();
        $this->artisan('passetemps:annuler-demandes-sans-reponse')->assertSuccessful();

        $this->assertSame('en_attente', $reservation->refresh()->paiement->statut);
        $this->assertSame('en_attente', $reservation->statut);
    }

    public function test_une_vieille_demande_payee_se_confirme_au_lieu_de_s_annuler(): void
    {
        $payee = $this->reservation(ageHeures: 30);
        $impayee = $this->reservation(ageHeures: 30);
        $this->payer($payee)->assertOk();
        $this->payer($impayee)->assertOk();
        $this->issues['F1'] = 'completed';

        $this->artisan('passetemps:annuler-demandes-sans-reponse')->assertSuccessful();

        $this->assertSame('confirmee', $payee->refresh()->statut);
        $this->assertSame('annulee', $impayee->refresh()->statut);
    }

    public function test_une_facture_de_plus_de_trois_jours_n_est_plus_relue(): void
    {
        $this->payer($this->reservation())->assertOk();
        $this->travel(73)->hours();
        Http::assertSentCount(2);

        $this->artisan('passetemps:rapprocher-les-paiements')->assertSuccessful();

        Http::assertSentCount(2);
    }
}
