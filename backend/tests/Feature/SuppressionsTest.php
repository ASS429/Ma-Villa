<?php

namespace Tests\Feature;

use App\Models\Logement;
use App\Models\Paiement;
use App\Models\Reservation;
use App\Models\Tarif;
use App\Models\User;
use App\Models\Villa;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Supprimer un tarif, un logement, une annonce ou un compte n'emporte jamais
 * une réservation payée ni son paiement.
 *
 * Les clés étrangères d'origine étaient toutes en cascade : refaire son prix,
 * ou fermer le compte d'un client, effaçait l'argent reçu de tous les écrans.
 */
class SuppressionsTest extends TestCase
{
    use RefreshDatabase;

    private User $proprietaire;
    private User $client;
    private User $admin;
    private Villa $villa;
    private Logement $logement;
    private Tarif $tarif;

    protected function setUp(): void
    {
        parent::setUp();

        $this->proprietaire = User::factory()->proprietaire()->create();
        $this->client = User::factory()->client()->create();
        $this->admin = User::factory()->admin()->create();
        $this->villa = Villa::factory()->validee()->create(['user_id' => $this->proprietaire->id]);
        $this->logement = Logement::create([
            'villa_id' => $this->villa->id, 'nom' => 'Suite', 'type' => 'chambre', 'capacite' => 2, 'disponible' => true,
        ]);
        $this->tarif = Tarif::create(['logement_id' => $this->logement->id, 'type_tarif' => 'nuitee', 'prix' => 80000]);
    }

    private function reservation(string $statut = 'confirmee', int $debut = -5, int $fin = -3): Reservation
    {
        return Reservation::create([
            'user_id' => $this->client->id, 'logement_id' => $this->logement->id, 'tarif_id' => $this->tarif->id,
            'date_debut' => now()->addDays($debut)->toDateString(), 'date_fin' => now()->addDays($fin)->toDateString(),
            'nb_personnes' => 2, 'montant_total' => 160000, 'statut' => $statut,
        ]);
    }

    private function payee(): Reservation
    {
        $r = $this->reservation();
        Paiement::create([
            'reservation_id' => $r->id, 'methode' => 'wave', 'montant' => 160000, 'statut' => 'reussi',
            'reference' => 'MV-SUPPR', 'commission' => 20400, 'montant_proprietaire' => 139600, 'taux_commission' => 0.1275,
        ]);

        return $r;
    }

    private function argentIntact(): void
    {
        $this->assertDatabaseCount('reservations', 1);
        $this->assertDatabaseCount('paiements', 1);
    }

    public function test_un_tarif_deja_reserve_ne_se_supprime_pas(): void
    {
        $this->payee();

        $this->actingAs($this->proprietaire, 'sanctum')
            ->deleteJson("/api/logements/{$this->logement->id}/tarifs/{$this->tarif->id}")
            ->assertStatus(409)
            ->assertJsonPath('message', fn ($m) => str_contains($m, 'réservations'));

        $this->argentIntact();
        $this->assertDatabaseHas('tarifs', ['id' => $this->tarif->id]);
    }

    public function test_un_tarif_jamais_reserve_se_supprime(): void
    {
        $this->actingAs($this->proprietaire, 'sanctum')
            ->deleteJson("/api/logements/{$this->logement->id}/tarifs/{$this->tarif->id}")
            ->assertOk();

        $this->assertDatabaseMissing('tarifs', ['id' => $this->tarif->id]);
    }

    public function test_un_client_qui_a_paye_ne_se_supprime_pas(): void
    {
        $this->payee();

        $this->actingAs($this->admin, 'sanctum')
            ->deleteJson("/api/admin/utilisateurs/{$this->client->id}")
            ->assertStatus(409)
            ->assertJsonPath('a_fermer', true);

        $this->argentIntact();
        $this->assertDatabaseHas('users', ['id' => $this->client->id]);
    }

    public function test_un_proprietaire_dont_un_client_a_paye_ne_se_supprime_pas(): void
    {
        $this->payee();

        $this->actingAs($this->admin, 'sanctum')
            ->deleteJson("/api/admin/utilisateurs/{$this->proprietaire->id}")
            ->assertStatus(409)
            ->assertJsonPath('a_fermer', true);

        $this->argentIntact();
        $this->assertDatabaseHas('villas', ['id' => $this->villa->id]);
    }

    public function test_un_compte_sans_argent_se_supprime_avec_ses_demandes(): void
    {
        $this->reservation('annulee');
        $this->villa->photos()->create(['url' => 'https://exemple.sn/uploads/a.jpg', 'ordre' => 0]);

        $this->actingAs($this->admin, 'sanctum')
            ->deleteJson("/api/admin/utilisateurs/{$this->proprietaire->id}")
            ->assertOk();

        $this->assertDatabaseMissing('users', ['id' => $this->proprietaire->id]);
        $this->assertDatabaseCount('villas', 0);
        $this->assertDatabaseCount('reservations', 0);
        // Polymorphes, elles restaient orphelines.
        $this->assertDatabaseCount('photos', 0);
    }

    public function test_un_sejour_a_venir_retient_l_annonce_et_le_logement(): void
    {
        $this->reservation('confirmee', 10, 12);

        $this->actingAs($this->proprietaire, 'sanctum')
            ->deleteJson("/api/villas/{$this->villa->id}/logements/{$this->logement->id}")->assertStatus(409);
        $this->actingAs($this->proprietaire, 'sanctum')
            ->deleteJson("/api/villas/{$this->villa->id}")->assertStatus(409);

        $this->assertDatabaseCount('reservations', 1);
    }

    public function test_une_annonce_aux_demandes_annulees_se_supprime(): void
    {
        $this->reservation('annulee');

        $this->actingAs($this->proprietaire, 'sanctum')
            ->deleteJson("/api/villas/{$this->villa->id}")->assertOk();

        $this->assertDatabaseCount('villas', 0);
        $this->assertDatabaseCount('reservations', 0);
    }

    /** Le filet : même un chemin qui oublierait la garde bute sur la base. */
    public function test_la_base_refuse_d_effacer_l_argent_en_cascade(): void
    {
        $r = $this->payee();

        foreach ([['reservations', $r->id], ['tarifs', $this->tarif->id], ['logements', $this->logement->id],
            ['villas', $this->villa->id], ['users', $this->client->id], ['users', $this->proprietaire->id]] as [$table, $id]) {
            try {
                DB::transaction(fn () => DB::table($table)->where('id', $id)->delete());
                $this->fail("La suppression dans {$table} aurait dû être refusée.");
            } catch (QueryException) {
                $this->argentIntact();
            }
        }
    }

    public function test_fermer_un_compte_garde_l_argent_et_coupe_l_acces(): void
    {
        $r = $this->payee();
        $r->paiement->forceFill(['reversement_id' => null])->save();
        $jeton = $this->client->createToken('auth_token')->plainTextToken;

        $this->actingAs($this->admin, 'sanctum')
            ->postJson("/api/admin/utilisateurs/{$this->client->id}/fermer")
            ->assertOk();

        $this->argentIntact();
        $ferme = $this->client->fresh();
        $this->assertSame("compte-ferme-{$ferme->id}@passetemps.sn", $ferme->email);
        $this->assertNull($ferme->phone);
        $this->assertSame(0, $ferme->tokens()->count());
        $this->assertDatabaseHas('journal_admin', ['action' => 'compte.ferme', 'cible_id' => $ferme->id]);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$jeton}")->getJson('/api/auth/me')->assertUnauthorized();
    }

    public function test_fermer_un_proprietaire_retire_ses_annonces(): void
    {
        $this->actingAs($this->admin, 'sanctum')
            ->postJson("/api/admin/utilisateurs/{$this->proprietaire->id}/fermer")->assertOk();

        $this->assertSame('rejetee', $this->villa->fresh()->statut);
    }

    public function test_un_proprietaire_a_qui_l_on_doit_de_l_argent_ne_se_ferme_pas(): void
    {
        $this->payee();

        $this->actingAs($this->admin, 'sanctum')
            ->postJson("/api/admin/utilisateurs/{$this->proprietaire->id}/fermer")
            ->assertStatus(409);

        $this->assertSame($this->proprietaire->email, $this->proprietaire->fresh()->email);
    }

    public function test_un_administrateur_ne_se_ferme_pas(): void
    {
        $collegue = User::factory()->admin()->create();

        $this->actingAs($this->admin, 'sanctum')
            ->postJson("/api/admin/utilisateurs/{$collegue->id}/fermer")->assertStatus(422);
    }
}
