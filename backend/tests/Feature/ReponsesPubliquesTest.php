<?php

namespace Tests\Feature;

use App\Models\Avis;
use App\Models\Disponibilite;
use App\Models\Logement;
use App\Models\Message;
use App\Models\Reservation;
use App\Models\Tarif;
use App\Models\User;
use App\Models\Villa;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * Ce que les routes sans compte ont le droit de dire — et rien de plus.
 *
 * Une relation chargée entière sert toutes ses colonnes : la fiche publique
 * donnait l'adresse et le numéro de l'auteur de chaque avis. Chaque réponse est
 * donc comparée à une liste blanche : une colonne ajoutée demain à un modèle
 * fera échouer un test au lieu de fuiter.
 */
class ReponsesPubliquesTest extends TestCase
{
    use RefreshDatabase;

    private User $client;
    private User $proprietaire;
    private Villa $villa;
    private Logement $logement;
    private Tarif $tarif;

    protected function setUp(): void
    {
        parent::setUp();

        $this->proprietaire = User::factory()->proprietaire()->create();
        $this->client = User::factory()->client()->create(['name' => 'Fatou Diop', 'email' => 'secret@exemple.sn', 'phone' => '77 123 45 67']);
        $this->villa = Villa::factory()->validee()->create(['user_id' => $this->proprietaire->id, 'telephone' => '78 000 11 22']);
        $this->villa->photos()->create(['url' => 'https://exemple.sn/uploads/a.jpg', 'ordre' => 0]);
        $this->logement = Logement::create(['villa_id' => $this->villa->id, 'nom' => 'Suite', 'type' => 'chambre', 'capacite' => 2, 'disponible' => true]);
        $this->tarif = Tarif::create(['logement_id' => $this->logement->id, 'type_tarif' => 'nuitee', 'prix' => 80000]);
        Avis::create(['user_id' => $this->client->id, 'villa_id' => $this->villa->id, 'note' => 5, 'commentaire' => 'Bien']);
        Disponibilite::create([
            'logement_id' => $this->logement->id, 'date_debut' => now()->addDays(3), 'date_fin' => now()->addDays(4),
            'disponible' => false, 'motif' => 'Loué en direct à M. X',
        ]);
    }

    /** @param  list<string>  $permises */
    private function seulement(array $permises, array $objet, string $ou): void
    {
        $this->assertSame([], array_values(array_diff(array_keys($objet), $permises)), "{$ou} sert un champ non prévu.");
    }

    private const VILLA = [
        'id', 'user_id', 'nom', 'description', 'adresse', 'ville', 'quartier', 'latitude', 'longitude', 'statut', 'vedette',
        'position_approximative', 'created_at', 'updated_at', 'photos', 'prix_min', 'prix_min_unite', 'note_moyenne',
        'avis_count', 'capacite_max', 'a_piscine', 'a_climatisation',
    ];

    private const LOGEMENT = [
        'id', 'villa_id', 'categorie_id', 'meuble', 'type', 'nom', 'description', 'capacite', 'nuits_minimum', 'jour_de_battement', 'disponible',
        'created_at', 'updated_at', 'tarifs', 'photos',
    ];

    public function test_la_fiche_ne_dit_de_l_auteur_d_un_avis_que_son_prenom(): void
    {
        $r = $this->getJson("/api/villas/{$this->villa->id}")->assertOk();

        $this->assertSame('Fatou D.', $r->json('avis.0.client.name'));
        $this->seulement(['id', 'name', 'avatar'], $r->json('avis.0.client'), 'L’auteur d’un avis');
        $this->seulement(['id', 'name', 'avatar'], $r->json('proprietaire'), 'Le propriétaire');
        $this->seulement([...self::VILLA, 'logements', 'avis', 'proprietaire', 'encaisse_par_la_plateforme'], $r->json(), 'La fiche');
        $this->seulement(self::LOGEMENT, $r->json('logements.0'), 'Le logement d’une fiche');
        $this->assertStringNotContainsString('secret@exemple.sn', $r->getContent());
        $this->assertStringNotContainsString('123 45 67', $r->getContent());
        $this->assertStringNotContainsString('000 11 22', $r->getContent());
    }

    public function test_la_liste_et_les_logements_tiennent_a_leur_liste(): void
    {
        $carte = $this->getJson('/api/villas')->assertOk()->json('data.0');
        $this->seulement([...self::VILLA, 'avis'], $carte, 'La liste');
        $this->seulement(['id', 'villa_id', 'note'], $carte['avis'][0], 'La note sur une carte');
        $this->seulement(self::LOGEMENT, $this->getJson("/api/villas/{$this->villa->id}/logements")->assertOk()->json('0'), 'Les logements');

        $detail = $this->getJson("/api/villas/{$this->villa->id}/logements/{$this->logement->id}")->assertOk();
        $this->seulement([...self::LOGEMENT, 'disponibilites'], $detail->json(), 'Un logement');
        $this->seulement(['id', 'logement_id', 'date_debut', 'date_fin', 'disponible', 'created_at', 'updated_at'],
            $detail->json('disponibilites.0'), 'Une date fermée');
    }

    /** PostgreSQL rendait une erreur 500 ; SQLite ne le voit pas, d'où la lecture des routes. */
    public function test_un_identifiant_qui_n_est_pas_un_nombre_est_introuvable(): void
    {
        foreach (['/api/villas/undefined', '/api/villas/99999999999999999999', '/api/villas/undefined/occupation'] as $adresse) {
            $this->getJson($adresse)->assertNotFound();
        }

        $textes = ['id', 'hash', 'numero', 'type'];
        foreach (Route::getRoutes() as $route) {
            if (! str_starts_with($route->uri(), 'api/')) {
                continue;
            }
            foreach (array_diff($route->parameterNames(), $textes) as $parametre) {
                $this->assertSame('[0-9]{1,18}', $route->wheres[$parametre] ?? null, "{$route->uri()} : {$parametre}");
            }
        }
    }

    /** La note d'une fermeture est privée : seul qui gère l'annonce la lit. */
    public function test_la_note_d_une_fermeture_ne_sort_que_pour_qui_gere(): void
    {
        $adresse = "/api/logements/{$this->logement->id}/disponibilites";

        $this->getJson($adresse)->assertOk()->assertJsonMissingPath('0.motif');
        $this->actingAs($this->client, 'sanctum')->getJson($adresse)->assertOk()->assertJsonMissingPath('0.motif');
        $this->actingAs($this->proprietaire, 'sanctum')->getJson($adresse)->assertOk()->assertJsonPath('0.motif', 'Loué en direct à M. X');
        $this->actingAs($this->proprietaire, 'sanctum')->postJson($adresse, [
            'date_debut' => now()->addDays(20)->toDateString(), 'date_fin' => now()->addDays(21)->toDateString(), 'motif' => 'Travaux',
        ])->assertCreated()->assertJsonPath('motif', 'Travaux');
    }

    public function test_l_equipe_lit_un_fil_sans_l_eteindre_pour_les_parties(): void
    {
        $r = Reservation::create([
            'user_id' => $this->client->id, 'logement_id' => $this->logement->id, 'tarif_id' => $this->tarif->id,
            'date_debut' => now()->addDays(10)->toDateString(), 'date_fin' => now()->addDays(12)->toDateString(),
            'nb_personnes' => 2, 'montant_total' => 160000, 'statut' => 'confirmee',
        ]);
        Message::create(['reservation_id' => $r->id, 'user_id' => $this->client->id, 'corps' => 'Bonjour']);

        $this->actingAs(User::factory()->admin()->create(), 'sanctum')->getJson("/api/reservations/{$r->id}/messages")->assertOk();
        $this->assertSame(1, Message::whereNull('lu_le')->count());

        $this->actingAs($this->proprietaire, 'sanctum')->getJson("/api/reservations/{$r->id}/messages")->assertOk();
        $this->assertSame(0, Message::whereNull('lu_le')->count());
    }
}
