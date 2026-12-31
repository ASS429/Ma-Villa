<?php

namespace Tests\Feature;

use App\Models\Logement;
use App\Models\User;
use App\Models\Villa;
use App\Services\Relecture;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

/** Une annonce en ligne se modifie librement ; la console sait lesquelles relire. */
class RelectureDesAnnoncesTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $proprietaire;

    private Villa $villa;

    protected function setUp(): void
    {
        parent::setUp();
        config(['paiement.actif' => false, 'push.actif' => false]);
        $this->admin = User::factory()->admin()->create();
        $this->proprietaire = User::factory()->proprietaire()->create();
        $this->villa = Villa::factory()->validee()->create([
            'user_id' => $this->proprietaire->id, 'nom' => 'Villa Teranga', 'ville' => 'Saly',
            'description' => 'Au calme.', 'latitude' => 14.4, 'longitude' => -17.0,
        ]);
    }

    private function modifier(array $champs): void
    {
        $this->actingAs($this->proprietaire, 'sanctum')
            ->putJson("/api/villas/{$this->villa->id}", ['nom' => 'Villa Teranga', 'ville' => 'Saly', ...$champs])
            ->assertOk();
    }

    private function ligne(): ?array
    {
        return collect($this->actingAs($this->admin, 'sanctum')->getJson('/api/admin/attentes')->json('lignes'))
            ->firstWhere('cle', 'annonces_modifiees');
    }

    public function test_une_retouche_reste_en_ligne_et_se_signale(): void
    {
        $this->assertNull($this->ligne());
        $this->modifier(['description' => 'Au calme, avec piscine.']);

        $this->assertSame('validee', $this->villa->fresh()->statut);
        $this->assertSame('calme', $this->ligne()['gravite']);
    }

    public function test_un_numero_dans_le_texte_passe_en_tete(): void
    {
        $this->modifier(['nom' => 'Appelez-moi au 77 000 00 00']);
        $this->assertSame('urgent', $this->ligne()['gravite']);

        $annonce = $this->actingAs($this->admin, 'sanctum')->getJson('/api/admin/villas?statut=validee&modifiees=1')->json('data.0');
        $this->assertTrue($annonce['coordonnees']);

        $this->actingAs($this->admin, 'sanctum')->patchJson("/api/admin/villas/{$this->villa->id}/relue")->assertOk();
        $this->assertNull($this->ligne());
        $this->assertSame([], $this->actingAs($this->admin, 'sanctum')->getJson('/api/admin/villas?statut=validee&modifiees=1')->json('data'));
    }

    public function test_un_logement_ou_une_photo_ajoutes_se_signalent(): void
    {
        $logement = Logement::create([
            'villa_id' => $this->villa->id, 'nom' => 'Suite', 'type' => 'villa_entiere', 'capacite' => 4, 'disponible' => true,
        ]);
        $chemin = "/api/villas/{$this->villa->id}/logements/{$logement->id}";
        $corps = ['nom' => 'Suite', 'type' => 'villa_entiere', 'capacite' => 4];

        // Le nombre de places ne se relit pas.
        $this->actingAs($this->proprietaire, 'sanctum')->putJson($chemin, [...$corps, 'capacite' => 6])->assertOk();
        $this->assertNull($this->ligne());

        $this->actingAs($this->proprietaire, 'sanctum')->putJson($chemin, [...$corps, 'description' => 'WhatsApp direct, moins cher'])->assertOk();
        $this->assertSame('urgent', $this->ligne()['gravite']);
    }

    public function test_un_brouillon_se_relit_a_la_validation(): void
    {
        $this->villa->update(['statut' => 'brouillon']);
        $this->modifier(['description' => 'Appelez-moi']);
        $this->assertNull($this->villa->fresh()->modifiee_apres_validation_le);
    }

    public function test_le_public_ne_voit_pas_la_date(): void
    {
        $this->modifier(['description' => 'Autre texte.']);
        $this->app['auth']->forgetGuards();
        $this->assertArrayNotHasKey('modifiee_apres_validation_le', $this->getJson("/api/villas/{$this->villa->id}")->json());
    }

    public function test_un_proprietaire_ne_marque_pas_son_annonce_relue(): void
    {
        $this->actingAs($this->proprietaire, 'sanctum')->patchJson("/api/admin/villas/{$this->villa->id}/relue")->assertForbidden();
    }

    #[TestWith(['Appelez au 77 123 45 67'])]
    #[TestWith(['réservations : 761234567'])]
    #[TestWith(['+33 6 12 34 56 78'])]
    #[TestWith(['ma page www.exemple.com'])]
    #[TestWith(['villa@exemple.sn'])]
    #[TestWith(['Contactez-nous en privé'])]
    #[TestWith(['Whats App direct'])]
    public function test_ce_qui_contourne_la_reservation(string $texte): void
    {
        $this->assertTrue(Relecture::invitentAReserverSansNous($texte));
    }

    #[TestWith(['À 300 m de la plage, 5 chambres, 25 000 F à 150 000 F la nuit'])]
    #[TestWith(['Location à 75 000 000 F ou 30 000 000 F'])]
    #[TestWith(['Contactez PasseTemps pour vos réservations sur www.passetemps.sn'])]
    #[TestWith(['Du 30 12 2026 au 02 01 2027'])]
    #[TestWith(['Lot 33, parcelle 120'])]
    #[TestWith([''])]
    public function test_ce_qui_ne_contourne_rien(string $texte): void
    {
        $this->assertFalse(Relecture::invitentAReserverSansNous($texte, null));
    }
}
