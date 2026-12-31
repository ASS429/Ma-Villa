<?php

namespace Tests\Feature;

use App\Models\Commande;
use App\Models\Oeuvre;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * La boutique d'œuvres d'art.
 *
 * Deux règles portent tout le reste, et ce sont les deux seules qui coûtent
 * de l'argent si on les manque : **aucun montant ne vient de la requête**, et
 * **une œuvre ne se vend qu'une fois**.
 */
class BoutiqueTest extends TestCase
{
    use RefreshDatabase;

    private User $client;
    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->client = User::factory()->client()->create();
        $this->admin = User::factory()->admin()->create();

        config([
            'boutique.actif' => true,
            // Les deux moyens ouverts par défaut : chaque test qui en ferme un
            // le dit. Le paiement en ligne suit sa propre bascule depuis le
            // 14 septembre 2026, et `en_ligne` n'est accepté que s'il est ouvert.
            'paiement.actif' => true,
            'boutique.paiement_a_la_livraison' => true,
            'boutique.livraison.zones' => [
                'dakar'   => ['nom' => 'Dakar', 'frais' => 2000, 'delai' => '24 h'],
                'regions' => ['nom' => 'Régions', 'frais' => 5000, 'delai' => '3 jours'],
                'retrait' => ['nom' => 'Retrait', 'frais' => 0, 'delai' => 'RDV'],
            ],
        ]);
    }

    private function oeuvre(array $attributs = []): Oeuvre
    {
        return Oeuvre::create(array_merge([
            'titre'     => 'Teranga',
            'artiste'   => 'Awa Diop',
            'categorie' => 'tableaux',
            'prix'      => 150000,
            'stock'     => 1,
            'statut'    => 'publiee',
        ], $attributs));
    }

    /** @return array<string, mixed> */
    private function commandeValide(Oeuvre $oeuvre, array $sup = []): array
    {
        return array_merge([
            'oeuvre_id'      => $oeuvre->id,
            'zone_livraison' => 'dakar',
            'mode_paiement'  => 'livraison',
            'destinataire'   => 'Fatou Ndiaye',
            'telephone'      => '+221 77 000 00 00',
            'adresse'        => 'Sacré-Cœur 3, villa 12',
            'ville'          => 'Dakar',
        ], $sup);
    }

    /* ── La boutique fermée n'existe pas ─────────────────────────── */

    /**
     * 404 et non 503 : un 503 dirait « ça existe, revenez plus tard » et
     * inviterait les moteurs à garder l'adresse.
     */
    public function test_la_boutique_fermee_repond_404(): void
    {
        config(['boutique.actif' => false]);
        $oeuvre = $this->oeuvre();

        $this->getJson('/api/oeuvres')->assertStatus(404);
        $this->getJson("/api/oeuvres/{$oeuvre->id}")->assertStatus(404);

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre))
             ->assertStatus(404);

        $this->assertSame(0, Commande::count());
    }

    /* ── La vitrine ──────────────────────────────────────────────── */

    public function test_la_vitrine_cache_les_brouillons_mais_garde_les_vendues(): void
    {
        $this->oeuvre(['titre' => 'Publiée']);
        $this->oeuvre(['titre' => 'Vendue', 'statut' => 'vendue']);
        $this->oeuvre(['titre' => 'Brouillon', 'statut' => 'brouillon']);

        // Sur le JSON décodé : la réponse échappe les accents en é, et une
        // comparaison de chaînes brutes chercherait « Publiée » en vain.
        $titres = collect($this->getJson('/api/oeuvres')->assertOk()->json('data'))
            ->pluck('titre')->all();

        $this->assertContains('Publiée', $titres);
        $this->assertContains('Vendue', $titres, 'Une galerie qui efface ce qu\'elle a vendu perd la preuve qu\'elle vend.');
        $this->assertNotContains('Brouillon', $titres);
    }

    public function test_la_vitrine_montre_le_disponible_avant_le_vendu(): void
    {
        $this->oeuvre(['titre' => 'Déjà partie', 'statut' => 'vendue']);
        $this->oeuvre(['titre' => 'Encore là']);

        $liste = $this->getJson('/api/oeuvres')->json('data');

        $this->assertSame('Encore là', $liste[0]['titre']);
    }

    public function test_un_brouillon_est_introuvable_pour_le_public(): void
    {
        $oeuvre = $this->oeuvre(['statut' => 'brouillon']);

        $this->getJson("/api/oeuvres/{$oeuvre->id}")->assertStatus(404);
        $this->actingAs($this->admin, 'sanctum')->getJson("/api/oeuvres/{$oeuvre->id}")->assertOk();
    }

    /* ── L'argent ────────────────────────────────────────────────── */

    /**
     * Le prix vient de l'œuvre et les frais de la configuration. C'est la
     * leçon de la faille du tarif, où le client choisissait ce qu'il payait.
     */
    public function test_les_montants_envoyes_dans_la_requete_sont_ignores(): void
    {
        $oeuvre = $this->oeuvre(['prix' => 150000]);

        $reponse = $this->actingAs($this->client, 'sanctum')->postJson('/api/commandes', $this->commandeValide($oeuvre, [
            'montant_oeuvre'  => 1,
            'frais_livraison' => 0,
            'montant_total'   => 1,
            'prix'            => 1,
        ]));

        $reponse->assertStatus(201);

        $commande = Commande::first();
        $this->assertSame(150000, $commande->montant_oeuvre);
        $this->assertSame(2000, $commande->frais_livraison);
        $this->assertSame(152000, $commande->montant_total);
    }

    public function test_les_frais_suivent_la_zone(): void
    {
        foreach ([['dakar', 2000], ['regions', 5000], ['retrait', 0]] as [$zone, $frais]) {
            $oeuvre = $this->oeuvre();

            $this->actingAs($this->client, 'sanctum')
                 ->postJson('/api/commandes', $this->commandeValide($oeuvre, ['zone_livraison' => $zone]))
                 ->assertStatus(201);

            $commande = Commande::latest('id')->first();
            $this->assertSame($frais, $commande->frais_livraison, "Zone {$zone}");
            $this->assertSame(150000 + $frais, $commande->montant_total);
        }
    }

    public function test_une_zone_non_desservie_est_refusee(): void
    {
        $oeuvre = $this->oeuvre();

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre, ['zone_livraison' => 'paris']))
             ->assertStatus(422);

        $this->assertSame(0, Commande::count());
    }

    /**
     * Le prix est recopié à la commande : le relever ensuite ne doit pas
     * réécrire une vente passée.
     */
    public function test_le_prix_est_fige_a_la_commande(): void
    {
        $oeuvre = $this->oeuvre(['prix' => 100000]);

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre));

        $oeuvre->update(['prix' => 900000]);

        $this->assertSame(100000, Commande::first()->montant_oeuvre);
        $this->assertSame('Teranga', Commande::first()->oeuvre_titre);
    }

    /* ── Une œuvre ne se vend qu'une fois ────────────────────────── */

    public function test_commander_retire_l_oeuvre_de_la_vente(): void
    {
        $oeuvre = $this->oeuvre();

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre))
             ->assertStatus(201);

        $this->assertSame('vendue', $oeuvre->refresh()->statut);
    }

    /**
     * Le cas qui compte : un second acheteur sur la même pièce. Vendre deux
     * fois la même toile est le seul incident qu'une galerie ne rattrape pas.
     */
    public function test_une_oeuvre_deja_vendue_ne_peut_plus_etre_commandee(): void
    {
        $oeuvre = $this->oeuvre();
        $autre = User::factory()->client()->create();

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre))
             ->assertStatus(201);

        $this->actingAs($autre, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre))
             ->assertStatus(409);

        $this->assertSame(1, Commande::count());
    }

    /** Une œuvre en brouillon n'est pas non plus commandable. */
    public function test_un_brouillon_ne_peut_pas_etre_commande(): void
    {
        $oeuvre = $this->oeuvre(['statut' => 'brouillon']);

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre))
             ->assertStatus(409);
    }

    /* ── L'annulation libère ─────────────────────────────────────── */

    public function test_annuler_remet_l_oeuvre_en_vente(): void
    {
        $oeuvre = $this->oeuvre();

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre));
        $commande = Commande::first();

        $this->actingAs($this->client, 'sanctum')
             ->patchJson("/api/commandes/{$commande->id}/annuler")
             ->assertOk();

        $this->assertSame('annulee', $commande->refresh()->statut);
        $this->assertSame('publiee', $oeuvre->refresh()->statut, 'Une pièce immobilisée par une commande abandonnée est invendable.');
    }

    public function test_une_commande_expediee_ne_s_annule_plus(): void
    {
        $oeuvre = $this->oeuvre();
        $this->actingAs($this->client, 'sanctum')->postJson('/api/commandes', $this->commandeValide($oeuvre));
        $commande = Commande::first();
        $commande->update(['statut' => 'expediee']);

        $this->actingAs($this->client, 'sanctum')
             ->patchJson("/api/commandes/{$commande->id}/annuler")
             ->assertStatus(409);
    }

    /* ── Accès ───────────────────────────────────────────────────── */

    public function test_un_tiers_ne_voit_pas_la_commande_d_un_autre(): void
    {
        $oeuvre = $this->oeuvre();
        $this->actingAs($this->client, 'sanctum')->postJson('/api/commandes', $this->commandeValide($oeuvre));
        $commande = Commande::first();

        $intrus = User::factory()->client()->create();

        $this->actingAs($intrus, 'sanctum')->getJson("/api/commandes/{$commande->id}")->assertStatus(403);
        $this->actingAs($intrus, 'sanctum')->patchJson("/api/commandes/{$commande->id}/annuler")->assertStatus(403);
    }

    /* ── Commander sans compte (31 décembre 2026) ─────────────────── */

    public function test_un_visiteur_commande_sans_compte_et_regle_a_la_livraison(): void
    {
        $oeuvre = $this->oeuvre(['stock' => 3]);

        $this->postJson('/api/commandes', $this->commandeValide($oeuvre))
            ->assertCreated()
            ->assertJsonPath('statut', 'confirmee')
            ->assertJsonPath('user_id', null)
            ->assertJsonPath('montant_total', 152000);

        $this->assertSame(2, $oeuvre->fresh()->stock);
    }

    public function test_un_visiteur_ne_peut_ni_payer_en_ligne_ni_lire_une_commande(): void
    {
        $oeuvre = $this->oeuvre();

        $this->postJson('/api/commandes', $this->commandeValide($oeuvre, ['mode_paiement' => 'en_ligne']))
            ->assertJsonValidationErrors('mode_paiement');
        $this->assertSame(0, Commande::count());

        $commande = $this->postJson('/api/commandes', $this->commandeValide($oeuvre))->json('id');
        $this->getJson("/api/commandes/{$commande}")->assertStatus(401);

        // Sans propriétaire, elle n'appartient pas pour autant au premier compte venu.
        $this->actingAs($this->client, 'sanctum')->getJson("/api/commandes/{$commande}")->assertStatus(403);
        $this->actingAs($this->client, 'sanctum')->patchJson("/api/commandes/{$commande}/annuler")->assertStatus(403);
    }

    public function test_un_numero_injoignable_ou_un_robot_n_immobilise_rien(): void
    {
        $oeuvre = $this->oeuvre();

        $this->postJson('/api/commandes', $this->commandeValide($oeuvre, ['telephone' => '12']))
            ->assertJsonValidationErrors('telephone');
        $this->postJson('/api/commandes', $this->commandeValide($oeuvre, ['site_web' => 'http://x']))
            ->assertCreated();

        $this->assertSame(0, Commande::count());
        $this->assertSame(1, $oeuvre->fresh()->stock);
    }

    /* ── Tailles et quantité ──────────────────────────────────────── */

    private function tshirt(): Oeuvre
    {
        return $this->oeuvre([
            'prix' => 7000,
            'tailles' => [['nom' => 'M', 'stock' => 2], ['nom' => 'L', 'stock' => 1]],
        ]);
    }

    public function test_le_stock_total_est_la_somme_des_tailles(): void
    {
        $this->actingAs($this->admin, 'sanctum')->postJson('/api/admin/oeuvres', [
            'titre' => 'T-shirt', 'artiste' => 'Guddi', 'categorie' => 'vetements', 'prix' => 7000,
            'stock' => 99, 'tailles' => [['nom' => 'M', 'stock' => 2], ['nom' => 'L', 'stock' => 5]],
        ])->assertCreated()->assertJsonPath('stock', 7);

        $tshirt = Oeuvre::first();
        $this->patchJson("/api/admin/oeuvres/{$tshirt->id}", ['stock' => 50])->assertOk()->assertJsonPath('stock', 7);
        $this->patchJson("/api/admin/oeuvres/{$tshirt->id}", ['tailles' => [['nom' => 'M', 'stock' => 1], ['nom' => 'm', 'stock' => 1]]])
            ->assertUnprocessable();
        $this->patchJson("/api/admin/oeuvres/{$tshirt->id}", ['tailles' => [], 'stock' => 4])
            ->assertOk()->assertJsonPath('stock', 4)->assertJsonPath('tailles', null);
    }

    public function test_commander_retire_les_exemplaires_de_la_taille_choisie(): void
    {
        $tshirt = $this->tshirt();

        $this->postJson('/api/commandes', $this->commandeValide($tshirt, ['taille' => 'M', 'quantite' => 2, 'montant_total' => 1]))
            ->assertCreated()
            ->assertJsonPath('taille', 'M')
            ->assertJsonPath('quantite', 2)
            ->assertJsonPath('montant_oeuvre', 14000)
            ->assertJsonPath('montant_total', 16000);

        $tshirt->refresh();
        $this->assertSame([0, 1], array_column($tshirt->tailles, 'stock'));
        $this->assertSame(1, $tshirt->stock);
        $this->assertSame('publiee', $tshirt->statut);
    }

    public function test_une_taille_absente_epuisee_ou_insuffisante_est_refusee(): void
    {
        $tshirt = $this->tshirt();
        $commander = fn (array $sup) => $this->postJson('/api/commandes', $this->commandeValide($tshirt, $sup));

        $commander([])->assertJsonValidationErrors('articles.0.taille');
        $commander(['taille' => 'XS'])->assertJsonValidationErrors('articles.0.taille');
        $commander(['taille' => 'L', 'quantite' => 2])->assertJsonValidationErrors('articles.0.quantite');
        $commander(['taille' => 'L', 'quantite' => 0])->assertJsonValidationErrors('articles.0.quantite');
        $commander(['taille' => 'L'])->assertCreated();
        $commander(['taille' => 'L'])->assertJsonValidationErrors('articles.0.quantite');

        $this->assertSame(1, Commande::count());
        $this->assertSame(2, $tshirt->fresh()->stock);
    }

    public function test_une_commande_ne_vide_pas_un_rayon(): void
    {
        $panier = $this->oeuvre(['stock' => 100]);

        $this->postJson('/api/commandes', $this->commandeValide($panier, ['quantite' => 11]))
            ->assertJsonValidationErrors('articles.0.quantite');
        $this->assertSame(100, $panier->fresh()->stock);
    }

    public function test_annuler_rend_les_exemplaires_a_leur_taille(): void
    {
        $tshirt = $this->oeuvre(['prix' => 7000, 'tailles' => [['nom' => 'M', 'stock' => 2]]]);
        $id = $this->postJson('/api/commandes', $this->commandeValide($tshirt, ['taille' => 'M', 'quantite' => 2]))->json('id');
        $this->assertSame('vendue', $tshirt->fresh()->statut);

        $this->actingAs($this->admin, 'sanctum')
            ->patchJson("/api/admin/commandes/{$id}/statut", ['statut' => 'annulee'])->assertOk();

        $tshirt->refresh();
        $this->assertSame([['nom' => 'M', 'stock' => 2]], $tshirt->tailles);
        $this->assertSame(2, $tshirt->stock);
        $this->assertSame('publiee', $tshirt->statut);
    }

    /* ── Le panier ───────────────────────────────────────────────── */

    /** @param array<int, array<string, mixed>> $articles */
    private function panierValide(array $articles, array $sup = []): array
    {
        $commande = $this->commandeValide(new Oeuvre, $sup + ['articles' => $articles]);
        unset($commande['oeuvre_id']);

        return $commande;
    }

    public function test_un_numero_ne_garde_pas_plus_de_trois_commandes_ouvertes(): void
    {
        $oeuvre = $this->oeuvre(['stock' => 20]);
        $commander = fn (string $numero) => $this->postJson('/api/commandes', $this->commandeValide($oeuvre, ['telephone' => $numero]));

        $commander('77 123 45 67')->assertCreated();
        $commander('+221 77 123 45 67')->assertCreated();
        $derniere = $commander('00221 77 123 45 67')->assertCreated()->json('id');
        $commander('771234567')->assertUnprocessable()->assertJsonValidationErrors('telephone');
        $commander('78 123 45 67')->assertCreated();

        // Livrée, elle ne compte plus.
        Commande::whereKey($derniere)->update(['statut' => 'livree']);
        $commander('771234567')->assertCreated();
        $this->assertSame(15, $oeuvre->fresh()->stock);
    }

    public function test_un_panier_fait_une_commande_et_une_seule_livraison(): void
    {
        $tshirt = $this->tshirt();
        $panier = $this->oeuvre(['titre' => 'Panier', 'prix' => 2000, 'stock' => 100]);

        $id = $this->postJson('/api/commandes', $this->panierValide([
            ['oeuvre_id' => $panier->id, 'quantite' => 3],
            ['oeuvre_id' => $tshirt->id, 'taille' => 'M', 'quantite' => 1],
            ['oeuvre_id' => $tshirt->id, 'taille' => 'L', 'quantite' => 1],
        ], ['montant_total' => 1]))
            ->assertCreated()
            ->assertJsonPath('oeuvre_titre', 'Panier et 2 autres articles')
            ->assertJsonPath('montant_oeuvre', 20000)
            ->assertJsonPath('frais_livraison', 2000)
            ->assertJsonPath('montant_total', 22000)
            ->assertJsonCount(3, 'lignes')
            ->assertJsonPath('lignes.0.montant', 6000)
            ->assertJsonPath('lignes.2.taille', 'L')
            ->json('id');

        $this->assertSame(97, $panier->fresh()->stock);
        $this->assertSame([1, 0], array_column($tshirt->fresh()->tailles, 'stock'));

        // En console : deux tailles du même article ne font pas deux commandes.
        $this->actingAs($this->admin, 'sanctum');
        $liste = collect($this->getJson('/api/admin/oeuvres')->assertOk()->json('data'))->keyBy('id');
        $this->assertSame(1, $liste[$tshirt->id]['commandes_actives']);

        // Annuler rend chaque article à son stock, chaque exemplaire à sa taille.
        $this->patchJson("/api/admin/commandes/{$id}/statut", ['statut' => 'annulee'])->assertOk();
        $this->assertSame(100, $panier->fresh()->stock);
        $this->assertSame([2, 1], array_column($tshirt->fresh()->tailles, 'stock'));
        $this->assertSame(0, collect($this->getJson('/api/admin/oeuvres')->json('data'))->keyBy('id')[$tshirt->id]['commandes_actives']);
    }

    public function test_un_article_refuse_ne_retire_rien_aux_autres(): void
    {
        $panier = $this->oeuvre(['titre' => 'Panier', 'prix' => 2000, 'stock' => 100]);
        $tshirt = $this->tshirt();
        $vendue = $this->oeuvre(['titre' => 'Teranga', 'stock' => 0, 'statut' => 'vendue']);

        $this->postJson('/api/commandes', $this->panierValide([
            ['oeuvre_id' => $panier->id, 'quantite' => 3],
            ['oeuvre_id' => $tshirt->id, 'taille' => 'L', 'quantite' => 2],
        ]))->assertJsonValidationErrors('articles.1.quantite');

        $this->postJson('/api/commandes', $this->panierValide([
            ['oeuvre_id' => $panier->id],
            ['oeuvre_id' => $vendue->id],
        ]))->assertStatus(409)->assertJsonPath('message', "L'article « Teranga » vient d'être vendu. Il n'est plus disponible.");

        $this->postJson('/api/commandes', $this->panierValide([]))->assertJsonValidationErrors('articles');

        $this->assertSame(100, $panier->fresh()->stock);
        $this->assertSame(0, Commande::count());
    }

    public function test_un_article_commande_dans_un_panier_ne_se_supprime_pas(): void
    {
        $premier = $this->oeuvre(['stock' => 5]);
        $second = $this->oeuvre(['titre' => 'Panier', 'stock' => 5]);
        $this->postJson('/api/commandes', $this->panierValide([['oeuvre_id' => $premier->id], ['oeuvre_id' => $second->id]]))->assertCreated();

        $this->actingAs($this->admin, 'sanctum')->deleteJson("/api/admin/oeuvres/{$second->id}")->assertUnprocessable();
    }

    public function test_seul_l_admin_gere_le_stock(): void
    {
        $oeuvre = $this->oeuvre();

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/admin/oeuvres', ['titre' => 'X', 'artiste' => 'Y', 'prix' => 1000])
             ->assertStatus(403);

        $this->actingAs($this->client, 'sanctum')
             ->patchJson("/api/admin/oeuvres/{$oeuvre->id}", ['prix' => 1])
             ->assertStatus(403);
    }

    /**
     * Le jeton de facture identifie la transaction chez le prestataire : qui le
     * détient peut agir dessus.
     */
    public function test_le_jeton_du_prestataire_ne_sort_jamais(): void
    {
        $oeuvre = $this->oeuvre();
        $this->actingAs($this->client, 'sanctum')->postJson('/api/commandes', $this->commandeValide($oeuvre));
        $commande = Commande::first();
        $commande->update(['token_paydunya' => 'JETON-SECRET', 'reponse_prestataire' => ['x' => 1]]);

        $corps = $this->actingAs($this->client, 'sanctum')
                      ->getJson("/api/commandes/{$commande->id}")->getContent();

        $this->assertStringNotContainsString('JETON-SECRET', $corps);
        $this->assertStringNotContainsString('reponse_prestataire', $corps);
    }

    /* ── Le cycle de la commande ─────────────────────────────────── */

    public function test_payer_a_la_livraison_confirme_d_emblee(): void
    {
        $oeuvre = $this->oeuvre();

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre, ['mode_paiement' => 'livraison']))
             ->assertStatus(201)
             ->assertJsonPath('statut', 'confirmee');
    }

    public function test_payer_en_ligne_reste_en_attente_jusqu_au_reglement(): void
    {
        $oeuvre = $this->oeuvre();

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre, ['mode_paiement' => 'en_ligne']))
             ->assertStatus(201)
             ->assertJsonPath('statut', 'en_attente')
             ->assertJsonPath('statut_paiement', 'en_attente');
    }

    /** Livrer une commande payable à la livraison la solde : c'est là que l'argent passe. */
    public function test_livrer_solde_une_commande_payable_a_la_livraison(): void
    {
        $oeuvre = $this->oeuvre();
        $this->actingAs($this->client, 'sanctum')->postJson('/api/commandes', $this->commandeValide($oeuvre));
        $commande = Commande::first();

        $this->actingAs($this->admin, 'sanctum')
             ->patchJson("/api/admin/commandes/{$commande->id}/statut", ['statut' => 'livree'])
             ->assertOk();

        $commande->refresh();
        $this->assertSame('livree', $commande->statut);
        $this->assertSame('reussi', $commande->statut_paiement);
        $this->assertNotNull($commande->paye_le);
    }

    public function test_le_changement_de_statut_est_consigne(): void
    {
        $oeuvre = $this->oeuvre();
        $this->actingAs($this->client, 'sanctum')->postJson('/api/commandes', $this->commandeValide($oeuvre));
        $commande = Commande::first();

        $this->actingAs($this->admin, 'sanctum')
             ->patchJson("/api/admin/commandes/{$commande->id}/statut", ['statut' => 'expediee']);

        $this->assertDatabaseHas('journal_admin', [
            'action' => 'commande.statut',
            'cible_libelle' => 'Teranga',
        ]);
    }

    /** L'admin qui annule libère aussi l'œuvre. */
    public function test_l_admin_qui_annule_remet_l_oeuvre_en_vente(): void
    {
        $oeuvre = $this->oeuvre();
        $this->actingAs($this->client, 'sanctum')->postJson('/api/commandes', $this->commandeValide($oeuvre));
        $commande = Commande::first();

        $this->actingAs($this->admin, 'sanctum')
             ->patchJson("/api/admin/commandes/{$commande->id}/statut", ['statut' => 'annulee'])
             ->assertOk();

        $this->assertSame('publiee', $oeuvre->refresh()->statut);
    }

    /* ── Le stock ────────────────────────────────────────────────── */

    public function test_une_oeuvre_commandee_ne_se_supprime_pas(): void
    {
        $oeuvre = $this->oeuvre();
        $this->actingAs($this->client, 'sanctum')->postJson('/api/commandes', $this->commandeValide($oeuvre));

        $this->actingAs($this->admin, 'sanctum')
             ->deleteJson("/api/admin/oeuvres/{$oeuvre->id}")
             ->assertStatus(422);

        $this->assertDatabaseHas('oeuvres', ['id' => $oeuvre->id]);
    }

    public function test_une_oeuvre_jamais_commandee_se_supprime(): void
    {
        $oeuvre = $this->oeuvre();

        $this->actingAs($this->admin, 'sanctum')
             ->deleteJson("/api/admin/oeuvres/{$oeuvre->id}")
             ->assertOk();

        $this->assertDatabaseMissing('oeuvres', ['id' => $oeuvre->id]);
    }

    public function test_le_paiement_a_la_livraison_peut_etre_ferme(): void
    {
        config(['boutique.paiement_a_la_livraison' => false]);
        $oeuvre = $this->oeuvre();

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre, ['mode_paiement' => 'livraison']))
             ->assertStatus(422);

        $this->assertSame(0, Commande::count());
    }

    /**
     * Le trou du 14 septembre 2026 : paiement en ligne fermé (compte PayDunya
     * bloqué), une commande « en ligne » passait quand même, l'article quittait
     * la vitrine, puis personne ne pouvait la régler.
     */
    /** La carte, ouverte, se règle sur la page de PayDunya restreinte à la carte. */
    public function test_une_commande_se_regle_par_carte_sur_la_page_de_paydunya(): void
    {
        config([
            'paiement.moyens' => [['cle' => 'wave', 'nom' => 'Wave'], ['cle' => 'carte', 'nom' => 'Carte bancaire']],
            'paiement.paydunya.cle_maitre' => 'maitre', 'paiement.paydunya.cle_privee' => 'privee',
            'paiement.paydunya.cle_publique' => 'publique', 'paiement.paydunya.token' => 'jeton',
        ]);
        Http::fake([
            '*checkout-invoice/create' => Http::response([
                'response_code' => '00', 'response_text' => 'https://paydunya.com/checkout/invoice/OEUVRE1', 'token' => 'OEUVRE1',
            ]),
        ]);
        $id = $this->actingAs($this->client, 'sanctum')
            ->postJson('/api/commandes', $this->commandeValide($this->oeuvre(), ['mode_paiement' => 'en_ligne']))
            ->assertCreated()->json('id');

        $this->actingAs($this->client, 'sanctum')
            ->postJson("/api/commandes/{$id}/paiement", ['methode' => 'carte', 'telephone' => '771234567'])
            ->assertOk()
            ->assertJsonPath('url', 'https://paydunya.com/checkout/invoice/OEUVRE1');

        Http::assertSent(fn ($r) => str_contains($r->url(), 'checkout-invoice/create') && $r['invoice']['channels'] === ['card']);
        Http::assertNotSent(fn ($r) => str_contains($r->url(), 'softpay'));
    }

    public function test_on_ne_commande_pas_en_ligne_quand_le_paiement_est_ferme(): void
    {
        config(['paiement.actif' => false]);
        $oeuvre = $this->oeuvre();

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre, ['mode_paiement' => 'en_ligne']))
             ->assertStatus(422);

        $this->assertSame(0, Commande::count());
        $this->assertTrue($oeuvre->refresh()->estAchetable(), "L'article doit rester en vitrine.");
    }

    /** Paiement en ligne fermé, la livraison continue de vendre. */
    public function test_la_livraison_reste_possible_quand_le_paiement_est_ferme(): void
    {
        config(['paiement.actif' => false]);
        $oeuvre = $this->oeuvre();

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre, ['mode_paiement' => 'livraison']))
             ->assertStatus(201)
             ->assertJsonPath('statut', 'confirmee');
    }

    /** Aucun moyen ouvert : un refus qui le dit, pas une erreur de formulaire. */
    public function test_sans_aucun_moyen_de_reglement_la_commande_est_refusee(): void
    {
        config(['paiement.actif' => false, 'boutique.paiement_a_la_livraison' => false]);
        $oeuvre = $this->oeuvre();

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre))
             ->assertStatus(503);

        $this->assertSame(0, Commande::count());
        $this->assertTrue($oeuvre->refresh()->estAchetable());
    }

    /* ── Catégories ──────────────────────────────────────────────── */

    public function test_la_vitrine_filtre_par_categorie(): void
    {
        $this->oeuvre(['titre' => 'Un tableau', 'categorie' => 'tableaux']);
        $this->oeuvre(['titre' => 'Un bracelet', 'categorie' => 'bijoux']);

        $titres = collect($this->getJson('/api/oeuvres?categorie=bijoux')->assertOk()->json('data'))
            ->pluck('titre')->all();

        $this->assertSame(['Un bracelet'], $titres);
    }

    public function test_une_categorie_inconnue_est_refusee(): void
    {
        $this->getJson('/api/oeuvres?categorie=voitures')->assertStatus(422);
    }

    /**
     * Une catégorie vide n'est pas proposée : un filtre qui ne rend rien use la
     * confiance plus vite qu'il ne rend service.
     */
    public function test_les_categories_vides_ne_sont_pas_proposees(): void
    {
        $this->oeuvre(['titre' => 'Un bracelet', 'categorie' => 'bijoux']);

        $categories = $this->getJson('/api/oeuvres/categories')->assertOk()->json();

        $this->assertCount(1, $categories);
        $this->assertSame('bijoux', $categories[0]['cle']);
        $this->assertSame(1, $categories[0]['total']);
    }

    public function test_creer_un_article_sans_categorie_est_refuse(): void
    {
        $this->actingAs($this->admin, 'sanctum')
             ->postJson('/api/admin/oeuvres', ['titre' => 'X', 'artiste' => 'Y', 'prix' => 1000])
             ->assertStatus(422);
    }

    /* ── Stock ───────────────────────────────────────────────────── */

    /**
     * Le point que le vrai catalogue a imposé : la plupart des articles sont
     * reproductibles. Sans quantité, commander un bracelet aurait fait
     * disparaître les bracelets.
     */
    public function test_commander_un_article_en_serie_ne_retire_qu_un_exemplaire(): void
    {
        $oeuvre = $this->oeuvre(['categorie' => 'bijoux', 'stock' => 3]);

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre))
             ->assertStatus(201);

        $oeuvre->refresh();
        $this->assertSame(2, $oeuvre->stock);
        $this->assertSame('publiee', $oeuvre->statut, 'Il en reste : l\'article doit rester en vente.');
    }

    public function test_le_dernier_exemplaire_epuise_l_article(): void
    {
        $oeuvre = $this->oeuvre(['categorie' => 'bijoux', 'stock' => 1]);

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre));

        $oeuvre->refresh();
        $this->assertSame(0, $oeuvre->stock);
        $this->assertSame('vendue', $oeuvre->statut);
    }

    public function test_un_article_epuise_ne_peut_plus_etre_commande(): void
    {
        $oeuvre = $this->oeuvre(['categorie' => 'bijoux', 'stock' => 0]);

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre))
             ->assertStatus(409);
    }

    public function test_annuler_rend_l_exemplaire_au_stock(): void
    {
        $oeuvre = $this->oeuvre(['categorie' => 'bijoux', 'stock' => 2]);

        $this->actingAs($this->client, 'sanctum')
             ->postJson('/api/commandes', $this->commandeValide($oeuvre));
        $commande = Commande::first();

        $this->actingAs($this->client, 'sanctum')
             ->patchJson("/api/commandes/{$commande->id}/annuler")
             ->assertOk();

        $this->assertSame(2, $oeuvre->refresh()->stock);
    }

    /** Réapprovisionner remet l'article en vente, sans second geste. */
    public function test_reapprovisionner_remet_en_vente(): void
    {
        $oeuvre = $this->oeuvre(['categorie' => 'bijoux', 'stock' => 0, 'statut' => 'vendue']);

        $this->actingAs($this->admin, 'sanctum')
             ->patchJson("/api/admin/oeuvres/{$oeuvre->id}", ['stock' => 5])
             ->assertOk();

        $oeuvre->refresh();
        $this->assertSame(5, $oeuvre->stock);
        $this->assertSame('publiee', $oeuvre->statut);
    }

    /** Mais republier sans stock reste refusé : rien ne serait livrable. */
    public function test_republier_sans_stock_est_refuse(): void
    {
        $oeuvre = $this->oeuvre(['categorie' => 'bijoux', 'stock' => 0, 'statut' => 'vendue']);

        $this->actingAs($this->admin, 'sanctum')
             ->patchJson("/api/admin/oeuvres/{$oeuvre->id}", ['statut' => 'publiee'])
             ->assertStatus(422);

        $this->assertSame('vendue', $oeuvre->refresh()->statut);
    }

    /** La vitrine montre l'épuisé, mais après le disponible. */
    public function test_l_epuise_passe_apres_le_disponible(): void
    {
        $this->oeuvre(['titre' => 'Epuise', 'categorie' => 'bijoux', 'stock' => 0, 'statut' => 'vendue']);
        $this->oeuvre(['titre' => 'Dispo', 'categorie' => 'bijoux', 'stock' => 4]);

        $titres = collect($this->getJson('/api/oeuvres')->json('data'))->pluck('titre')->all();

        $this->assertSame('Dispo', $titres[0]);
    }

    /* ── Le prix d'entrée ────────────────────────────────────────── */

    /**
     * « À partir de » doit porter sur toute la sélection, pas sur la page
     * affichée : calculé côté écran, il annonçait un plancher plus élevé que
     * le vrai dès que le catalogue dépassait une page.
     */
    public function test_le_prix_d_entree_porte_sur_toute_la_selection(): void
    {
        foreach ([90000, 70000, 50000, 30000, 12000, 8000] as $i => $prix) {
            $this->oeuvre(['titre' => "Article {$i}", 'categorie' => 'bijoux', 'prix' => $prix]);
        }

        $reponse = $this->getJson('/api/oeuvres?par_page=6&tri=prix_desc');

        $this->assertCount(6, $reponse->json('data'));
        $this->assertSame(8000, $reponse->json('prix_min'));
    }

    /** Un article épuisé ne fixe pas le prix d'entrée : on ne peut pas le vendre. */
    public function test_un_article_epuise_ne_fixe_pas_le_prix_d_entree(): void
    {
        $this->oeuvre(['titre' => 'Bradé mais épuisé', 'prix' => 1000, 'stock' => 0, 'statut' => 'vendue']);
        $this->oeuvre(['titre' => 'Disponible', 'prix' => 40000]);

        $this->assertSame(40000, $this->getJson('/api/oeuvres')->json('prix_min'));
    }

    /** Le filtre déplace le prix d'entrée avec lui. */
    public function test_le_prix_d_entree_suit_la_categorie(): void
    {
        $this->oeuvre(['titre' => 'Un bijou', 'categorie' => 'bijoux', 'prix' => 9000]);
        $this->oeuvre(['titre' => 'Un tableau', 'categorie' => 'tableaux', 'prix' => 250000]);

        $this->assertSame(9000, $this->getJson('/api/oeuvres')->json('prix_min'));
        $this->assertSame(250000, $this->getJson('/api/oeuvres?categorie=tableaux')->json('prix_min'));
    }

    /** Rien d'achetable : pas de prix annoncé plutôt qu'un prix trompeur. */
    public function test_sans_article_achetable_aucun_prix_n_est_annonce(): void
    {
        $this->oeuvre(['stock' => 0, 'statut' => 'vendue']);

        $this->assertNull($this->getJson('/api/oeuvres')->json('prix_min'));
    }

    /* ── Annulations ─────────────────────────────────────────── */

    public function test_annuler_deux_fois_ne_remet_qu_un_exemplaire_en_stock(): void
    {
        $oeuvre = $this->oeuvre();
        $this->actingAs($this->client, 'sanctum')->postJson('/api/commandes', $this->commandeValide($oeuvre));
        $commande = Commande::first();

        $this->actingAs($this->client, 'sanctum')->patchJson("/api/commandes/{$commande->id}/annuler")->assertOk();
        $this->actingAs($this->client, 'sanctum')->patchJson("/api/commandes/{$commande->id}/annuler");

        $this->assertSame(1, (int) $oeuvre->refresh()->stock, 'Une pièce unique ne se vend pas deux fois.');
    }

    public function test_une_commande_payee_apres_son_annulation_reste_annulee(): void
    {
        $oeuvre = $this->oeuvre();
        $this->actingAs($this->client, 'sanctum')->postJson('/api/commandes', $this->commandeValide($oeuvre));
        $commande = Commande::first();
        $commande->forceFill([
            'mode_paiement' => 'en_ligne', 'statut' => 'annulee',
            'statut_paiement' => 'en_attente', 'token_paydunya' => 'JETON-C',
        ])->save();
        $commande->tentatives()->create(['token_paydunya' => 'JETON-C', 'montant' => $commande->montant_total]);

        Http::fake(['*checkout-invoice/confirm/*' => Http::response([
            'response_code' => '00', 'status' => 'completed',
            'invoice' => ['token' => 'JETON-C', 'total_amount' => $commande->montant_total],
        ])]);

        $this->actingAs($this->client, 'sanctum')->getJson("/api/commandes/{$commande->id}/paiement/statut")->assertOk();

        $this->assertSame('annulee', $commande->refresh()->statut);
        $this->assertSame('reussi', $commande->statut_paiement);
    }
}
