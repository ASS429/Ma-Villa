<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Villa;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class VillaTest extends TestCase
{
    use RefreshDatabase;

    // ── Public listing ───────────────────────────────────────────

    public function test_public_listing_returns_only_validated_villas(): void
    {
        Villa::factory()->validee()->count(3)->create();
        Villa::factory()->create(['statut' => 'en_attente']);
        Villa::factory()->create(['statut' => 'rejetee']);

        $response = $this->getJson('/api/villas');

        $response->assertOk();
        $data = $response->json('data');
        $this->assertCount(3, $data);
        foreach ($data as $villa) {
            $this->assertEquals('validee', $villa['statut']);
        }
    }

    /**
     * Un import crée ses annonces à la même seconde. Trier sur la seule date
     * laissait Postgres ranger ces égalités à son idée, page par page : le
     * 2 novembre 2026, deux annonces revenaient deux fois et deux autres ne
     * sortaient jamais, ni de la liste ni du plan du site, que le pré-rendu
     * construit en parcourant ces mêmes pages.
     */
    #[DataProvider('lesTris')]
    public function test_une_annonce_importee_sort_une_fois_et_une_seule(string $tri): void
    {
        $importees = Villa::factory()->validee()->count(30)->create(['created_at' => now()->subDay()]);

        $vues = [];
        for ($page = 1; $page <= 3; $page++) {
            array_push($vues, ...array_column(
                $this->getJson("/api/villas?page={$page}{$tri}")->assertOk()->json('data'),
                'id'
            ));
        }

        // À égalité, le plus récent d'abord : un ordre écrit, donc le même à
        // chaque page, quel que soit le moteur.
        $this->assertSame($importees->pluck('id')->sortDesc()->values()->all(), $vues);
    }

    public static function lesTris(): array
    {
        return [
            'par défaut'       => [''],
            'prix croissant'   => ['&tri=prix_asc'],
            'prix décroissant' => ['&tri=prix_desc'],
            'note'             => ['&tri=note'],
        ];
    }

    public function test_la_console_montre_aussi_chaque_annonce_importee(): void
    {
        $importees = Villa::factory()->validee()->count(12)->create(['created_at' => now()->subDay()]);
        $admin = User::factory()->create(['role' => 'admin']);

        $vues = [];
        for ($page = 1; $page <= 3; $page++) {
            array_push($vues, ...array_column(
                $this->actingAs($admin, 'sanctum')
                    ->getJson("/api/admin/villas?statut=validee&par_page=5&page={$page}")
                    ->assertOk()->json('data'),
                'id'
            ));
        }

        $this->assertSame($importees->pluck('id')->sortDesc()->values()->all(), $vues);
    }

    public function test_public_listing_is_paginated(): void
    {
        Villa::factory()->validee()->count(15)->create();

        $response = $this->getJson('/api/villas');

        $response->assertOk()
                 ->assertJsonStructure(['data', 'current_page', 'last_page', 'total', 'per_page']);
        $this->assertCount(12, $response->json('data'));
        $this->assertEquals(15, $response->json('total'));
        $this->assertEquals(2, $response->json('last_page'));
    }

    public function test_public_listing_filters_by_city(): void
    {
        Villa::factory()->validee()->create(['ville' => 'Dakar']);
        Villa::factory()->validee()->create(['ville' => 'Saly']);
        Villa::factory()->validee()->create(['ville' => 'Mbour']);

        $response = $this->getJson('/api/villas?ville=Saly');

        $response->assertOk();
        $this->assertCount(1, $response->json('data'));
        $this->assertEquals('Saly', $response->json('data.0.ville'));
    }

    public function test_public_listing_filters_vedette(): void
    {
        Villa::factory()->validee()->create(['vedette' => true]);
        Villa::factory()->validee()->create(['vedette' => false]);
        Villa::factory()->validee()->create(['vedette' => false]);

        $response = $this->getJson('/api/villas?vedette=1');

        $response->assertOk();
        $this->assertCount(1, $response->json('data'));
    }

    public function test_public_can_show_a_validated_villa(): void
    {
        $villa = Villa::factory()->validee()->create();

        $response = $this->getJson("/api/villas/{$villa->id}");

        $response->assertOk()
                 ->assertJsonFragment(['id' => $villa->id, 'nom' => $villa->nom]);
    }

    public function test_public_cannot_show_a_villa_pending_moderation(): void
    {
        $enAttente = Villa::factory()->create(['statut' => 'en_attente']);
        $rejetee   = Villa::factory()->rejetee()->create();

        $this->getJson("/api/villas/{$enAttente->id}")->assertNotFound();
        $this->getJson("/api/villas/{$rejetee->id}")->assertNotFound();
    }

    public function test_owner_can_preview_own_villa_pending_moderation(): void
    {
        $villa = Villa::factory()->create(['statut' => 'en_attente']);

        $this->actingAs($villa->proprietaire, 'sanctum')
             ->getJson("/api/villas/{$villa->id}")
             ->assertOk()
             ->assertJsonFragment(['id' => $villa->id]);
    }

    public function test_admin_can_preview_a_villa_pending_moderation(): void
    {
        $villa = Villa::factory()->create(['statut' => 'en_attente']);
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin, 'sanctum')
             ->getJson("/api/villas/{$villa->id}")
             ->assertOk();
    }

    public function test_other_user_cannot_preview_a_villa_pending_moderation(): void
    {
        $villa = Villa::factory()->create(['statut' => 'en_attente']);
        $autre = User::factory()->proprietaire()->create();

        $this->actingAs($autre, 'sanctum')
             ->getJson("/api/villas/{$villa->id}")
             ->assertNotFound();
    }

    // ── Agrégats affichés sur la carte de villa ──────────────────

    public function test_public_listing_exposes_price_rating_and_capacity(): void
    {
        $villa = Villa::factory()->validee()->create();
        $logement = $villa->logements()->create([
            'type' => 'chambre', 'nom' => 'Chambre 1', 'capacite' => 4, 'disponible' => true,
        ]);
        $logement->tarifs()->createMany([
            ['type_tarif' => 'nuitee', 'prix' => 45000],
            ['type_tarif' => 'journee', 'prix' => 25000],
        ]);
        $villa->avis()->createMany([
            ['user_id' => User::factory()->create()->id, 'note' => 4],
            ['user_id' => User::factory()->create()->id, 'note' => 5],
        ]);

        $data = $this->getJson('/api/villas')->assertOk()->json('data.0');

        $this->assertEquals(25000, $data['prix_min']);
        $this->assertEquals(4.5, (float) $data['note_moyenne']);
        $this->assertEquals(2, $data['avis_count']);
        $this->assertEquals(4, $data['capacite_max']);
    }

    public function test_public_listing_filters_by_availability_dates(): void
    {
        $libre    = Villa::factory()->validee()->create(['nom' => 'Villa libre']);
        $occupee  = Villa::factory()->validee()->create(['nom' => 'Villa occupee']);

        foreach ([$libre, $occupee] as $villa) {
            $logement = $villa->logements()->create([
                'type' => 'villa_entiere', 'nom' => 'Ensemble', 'capacite' => 6, 'disponible' => true,
            ]);
            $logement->tarifs()->create(['type_tarif' => 'nuitee', 'prix' => 50000]);
        }

        $logementOccupe = $occupee->logements()->first();
        $logementOccupe->reservations()->create([
            'user_id'       => User::factory()->create()->id,
            'tarif_id'      => $logementOccupe->tarifs()->first()->id,
            'date_debut'    => '2026-12-10',
            'date_fin'      => '2026-12-20',
            'nb_personnes'  => 2,
            'montant_total' => 500000,
            'statut'        => 'confirmee',
        ]);

        $data = $this->getJson('/api/villas?date_debut=2026-12-14&date_fin=2026-12-16')
                     ->assertOk()->json('data');

        $this->assertCount(1, $data);
        $this->assertEquals('Villa libre', $data[0]['nom']);
    }

    public function test_destinations_lists_only_cities_with_published_villas(): void
    {
        $this->villaAvec('A Saly', 25000)->update(['ville' => 'Saly']);
        $this->villaAvec('Aussi Saly', 40000)->update(['ville' => 'Saly']);
        // Une ville en attente de modération ne doit pas être proposée :
        // le visiteur cliquerait vers une page vide.
        Villa::factory()->create(['ville' => 'Kaolack', 'statut' => 'en_attente']);

        $data = $this->getJson('/api/destinations')->assertOk()->json();

        $villes = array_column($data, 'ville');
        $this->assertContains('Saly', $villes);
        $this->assertNotContains('Kaolack', $villes);
        $this->assertEquals(2, $data[array_search('Saly', $villes)]['nb']);
    }

    /**
     * Toutes les villes publiées, pas les six premières : l'accueil en tire
     * le nombre d'annonces et de villes (16 décembre 2026).
     */
    public function test_destinations_n_oublie_pas_la_septieme_ville(): void
    {
        foreach (['Saly', 'Dakar', 'Thiès', 'Ngaparou', 'Somone', 'Keur Massar', 'Ziguinchor'] as $i => $ville) {
            $this->villaAvec("Annonce $i", 20000)->update(['ville' => $ville]);
        }

        $data = $this->getJson('/api/destinations')->assertOk()->json();

        $this->assertCount(7, $data);
        $this->assertContains('Ziguinchor', array_column($data, 'ville'));
    }

    /**
     * « À partir de » porte sur la ville entière, pas sur l'annonce qui
     * l'illustre.
     *
     * Le prix était lu sur la villa retenue pour la photo. Juste tant qu'une
     * ville n'avait qu'une annonce ; le 23 septembre 2026, Saly en comptait
     * cinq et l'accueil annonçait 160 000 FCFA quand la moins chère était à
     * 17 000. C'est une promesse de prix, et elle faisait fuir.
     */
    public function test_le_prix_d_une_destination_est_le_plancher_de_la_ville(): void
    {
        // La plus chère en premier : c'est elle que retenait la vitrine.
        $this->villaAvec('La chère', 160000)->update(['ville' => 'Saly']);
        $this->villaAvec('La modeste', 17000)->update(['ville' => 'Saly']);

        $data = $this->getJson('/api/destinations')->assertOk()->json();
        $saly = $data[array_search('Saly', array_column($data, 'ville'))];

        $this->assertEquals(17000, (int) $saly['prix_min']);
    }

    // ── Filtre par note et tris ──────────────────────────────────
    //
    // Ces cas ne sont pas que fonctionnels : ils exercent le SQL de tri et de
    // filtrage, qui doit rester valide sur PostgreSQL (base de production) et
    // pas seulement sur SQLite. Les alias de SELECT ne sont réutilisables ni
    // dans HAVING ni dans une expression ORDER BY sur Postgres.

    /** Crée une villa validée avec un prix mini et, éventuellement, des notes. */
    private function villaAvec(string $nom, ?int $prix, array $notes = []): Villa
    {
        $villa = Villa::factory()->validee()->create(['nom' => $nom]);

        if ($prix !== null) {
            $logement = $villa->logements()->create([
                'type' => 'chambre', 'nom' => 'Chambre', 'capacite' => 2, 'disponible' => true,
            ]);
            $logement->tarifs()->create(['type_tarif' => 'nuitee', 'prix' => $prix]);
        }

        foreach ($notes as $note) {
            $villa->avis()->create(['user_id' => User::factory()->create()->id, 'note' => $note]);
        }

        return $villa;
    }

    public function test_public_listing_exposes_booleans_as_booleans(): void
    {
        // `vedette` remontait en entier 0/1 : côté React, `{villa.vedette && …}`
        // affichait alors un « 0 » sur chaque carte non mise en avant.
        $villa = $this->villaAvec('Avec piscine', 25000);
        $villa->logements()->create([
            'type' => 'piscine', 'nom' => 'Piscine', 'capacite' => 20, 'disponible' => true,
        ])->tarifs()->create(['type_tarif' => 'journee', 'prix' => 15000, 'avec_clim' => true]);

        $data = $this->getJson('/api/villas')->assertOk()->json('data.0');

        $this->assertIsBool($data['vedette']);
        $this->assertIsBool($data['a_piscine']);
        $this->assertIsBool($data['a_climatisation']);
        $this->assertTrue($data['a_piscine']);
        $this->assertTrue($data['a_climatisation']);
        $this->assertFalse($data['vedette']);
    }

    public function test_absent_amenities_are_false_not_null(): void
    {
        // Un SELECT 1 limité renvoyait `null` en l'absence de résultat : le
        // champ valait tantôt true, tantôt null, jamais false.
        $this->villaAvec('Sans piscine ni clim', 30000);

        $data = $this->getJson('/api/villas')->assertOk()->json('data.0');

        $this->assertIsBool($data['a_piscine']);
        $this->assertIsBool($data['a_climatisation']);
        $this->assertFalse($data['a_piscine']);
        $this->assertFalse($data['a_climatisation']);
    }

    public function test_public_listing_exposes_the_unit_of_the_cheapest_price(): void
    {
        $villa = Villa::factory()->validee()->create();
        $logement = $villa->logements()->create([
            'type' => 'chambre', 'nom' => 'Chambre', 'capacite' => 2, 'disponible' => true,
        ]);
        $logement->tarifs()->createMany([
            ['type_tarif' => 'nuitee', 'prix' => 60000],
            ['type_tarif' => 'demi_journee', 'prix' => 18000],
        ]);

        $data = $this->getJson('/api/villas')->assertOk()->json('data.0');

        $this->assertEquals(18000, $data['prix_min']);
        // « à partir de 18 000 FCFA » n'a pas le même sens à la nuitée.
        $this->assertEquals('demi_journee', $data['prix_min_unite']);
    }

    public function test_public_listing_filters_by_minimum_rating(): void
    {
        $this->villaAvec('Bien notee', 30000, [5, 4]);   // moyenne 4.5
        $this->villaAvec('Mal notee', 30000, [2, 3]);    // moyenne 2.5
        $this->villaAvec('Sans avis', 30000);

        $noms = collect($this->getJson('/api/villas?note_min=4')->assertOk()->json('data'))
            ->pluck('nom')->all();

        $this->assertEquals(['Bien notee'], $noms);
    }

    public function test_public_listing_sorts_by_price_ascending(): void
    {
        $this->villaAvec('Chere', 90000);
        $this->villaAvec('Bon marche', 20000);
        $this->villaAvec('Sans tarif', null);

        $noms = collect($this->getJson('/api/villas?tri=prix_asc')->assertOk()->json('data'))
            ->pluck('nom')->all();

        // Les villas sans tarif ferment la marche, quel que soit le moteur.
        $this->assertEquals(['Bon marche', 'Chere', 'Sans tarif'], $noms);
    }

    public function test_public_listing_sorts_by_price_descending(): void
    {
        $this->villaAvec('Chere', 90000);
        $this->villaAvec('Bon marche', 20000);
        $this->villaAvec('Sans tarif', null);

        $noms = collect($this->getJson('/api/villas?tri=prix_desc')->assertOk()->json('data'))
            ->pluck('nom')->all();

        $this->assertEquals(['Chere', 'Bon marche', 'Sans tarif'], $noms);
    }

    public function test_public_listing_sorts_by_rating(): void
    {
        $this->villaAvec('Moyenne', 30000, [3]);
        $this->villaAvec('Excellente', 30000, [5, 5]);
        $this->villaAvec('Sans avis', 30000);

        $noms = collect($this->getJson('/api/villas?tri=note')->assertOk()->json('data'))
            ->pluck('nom')->all();

        $this->assertEquals(['Excellente', 'Moyenne', 'Sans avis'], $noms);
    }

    public function test_public_listing_rejects_invalid_sort(): void
    {
        $this->getJson('/api/villas?tri=; drop table villas')->assertStatus(422);
    }

    public function test_cancelled_reservation_frees_the_dates(): void
    {
        $villa = Villa::factory()->validee()->create();
        $logement = $villa->logements()->create([
            'type' => 'villa_entiere', 'nom' => 'Ensemble', 'capacite' => 6, 'disponible' => true,
        ]);
        $tarif = $logement->tarifs()->create(['type_tarif' => 'nuitee', 'prix' => 50000]);
        $logement->reservations()->create([
            'user_id'       => User::factory()->create()->id,
            'tarif_id'      => $tarif->id,
            'date_debut'    => '2026-12-10',
            'date_fin'      => '2026-12-20',
            'nb_personnes'  => 2,
            'montant_total' => 500000,
            'statut'        => 'annulee',
        ]);

        $this->assertCount(
            1,
            $this->getJson('/api/villas?date_debut=2026-12-14&date_fin=2026-12-16')->json('data')
        );
    }

    // ── Proprietaire CRUD ────────────────────────────────────────

    public function test_proprietaire_can_create_villa(): void
    {
        $proprietaire = User::factory()->proprietaire()->create();

        $response = $this->actingAs($proprietaire, 'sanctum')
             ->postJson('/api/villas', [
                 'nom'         => 'Villa Ngor',
                 'description' => 'Belle villa avec vue mer',
                 'adresse'     => '42 Route de Ngor',
                 'ville'       => 'Dakar',
                 'telephone'   => '+221 77 000 00 00',
             ]);

        // Même complète, une annonce naît en **brouillon** : c'est le
        // propriétaire qui décide de la soumettre, par `POST /villas/{id}/publier`.
        // Créer et soumettre étaient un seul geste ; les séparer est ce qui
        // permet de s'arrêter au milieu sans rien perdre.
        $response->assertStatus(201)->assertJsonFragment(['nom' => 'Villa Ngor', 'statut' => 'brouillon']);
        $this->assertDatabaseHas('villas', ['nom' => 'Villa Ngor', 'user_id' => $proprietaire->id]);
    }

    public function test_client_cannot_create_villa(): void
    {
        $client = User::factory()->client()->create();

        $this->actingAs($client, 'sanctum')
             ->postJson('/api/villas', [
                 'nom'       => 'Villa Test',
                 'adresse'   => 'Rue Test',
                 'ville'     => 'Dakar',
                 'telephone' => '+221 77 000 00 00',
             ])->assertStatus(403);
    }

    public function test_unauthenticated_cannot_create_villa(): void
    {
        $this->postJson('/api/villas', ['nom' => 'Test'])->assertStatus(401);
    }

    public function test_proprietaire_can_update_own_villa(): void
    {
        $proprietaire = User::factory()->proprietaire()->create();
        $villa = Villa::factory()->create(['user_id' => $proprietaire->id]);

        $response = $this->actingAs($proprietaire, 'sanctum')
             ->putJson("/api/villas/{$villa->id}", [
                 'nom'         => 'Nouveau nom',
                 'description' => 'Nouvelle description',
                 'adresse'     => $villa->adresse,
                 'ville'       => $villa->ville,
                 'telephone'   => $villa->telephone,
             ]);

        $response->assertOk()->assertJsonFragment(['nom' => 'Nouveau nom']);
    }

    public function test_proprietaire_cannot_update_another_owners_villa(): void
    {
        $owner = User::factory()->proprietaire()->create();
        $other = User::factory()->proprietaire()->create();
        $villa = Villa::factory()->create(['user_id' => $owner->id]);

        $this->actingAs($other, 'sanctum')
             ->putJson("/api/villas/{$villa->id}", [
                 'nom'       => 'Hack',
                 'adresse'   => $villa->adresse,
                 'ville'     => $villa->ville,
                 'telephone' => $villa->telephone,
             ])->assertStatus(403);
    }

    public function test_proprietaire_can_delete_own_villa(): void
    {
        $proprietaire = User::factory()->proprietaire()->create();
        $villa = Villa::factory()->create(['user_id' => $proprietaire->id]);

        $this->actingAs($proprietaire, 'sanctum')
             ->deleteJson("/api/villas/{$villa->id}")
             ->assertOk();

        $this->assertDatabaseMissing('villas', ['id' => $villa->id]);
    }

    public function test_proprietaire_sees_only_own_villas(): void
    {
        $owner = User::factory()->proprietaire()->create();
        $other = User::factory()->proprietaire()->create();

        Villa::factory()->count(3)->create(['user_id' => $owner->id]);
        Villa::factory()->count(2)->create(['user_id' => $other->id]);

        $response = $this->actingAs($owner, 'sanctum')
             ->getJson('/api/proprietaire/villas');

        $response->assertOk();
        $this->assertCount(3, $response->json());
    }
}
