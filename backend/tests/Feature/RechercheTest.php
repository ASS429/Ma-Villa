<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Villa;
use App\Services\Recherche;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Les recherches de la console ignorent majuscules et accents (17 déc. 2026).
 *
 * Le `like` de SQLite ignore déjà la casse, pas les accents : sans
 * `Recherche::dans()`, « thies » ne trouverait pas « Thiès » ici non plus.
 */
class RechercheTest extends TestCase
{
    use RefreshDatabase;

    public function test_le_terme_est_plie_en_minuscules_sans_accents(): void
    {
        $this->assertSame('ecole thies', Recherche::plier('  ÉCOLE Thiès '));
    }

    public function test_les_annonces_se_trouvent_sans_accents_ni_majuscules(): void
    {
        $admin = User::factory()->admin()->create();
        Villa::factory()->create(['nom' => 'Résidence Ndèye', 'ville' => 'Thiès', 'statut' => 'validee']);
        Villa::factory()->create(['nom' => 'Villa Océan', 'ville' => 'Saly', 'statut' => 'validee']);

        foreach (['thies', 'THIÈS', 'ndeye', 'RESIDENCE'] as $terme) {
            $noms = collect($this->actingAs($admin, 'sanctum')
                ->getJson('/api/admin/villas?statut=validee&recherche='.urlencode($terme))
                ->assertOk()->json('data'))->pluck('nom');

            $this->assertSame(['Résidence Ndèye'], $noms->all(), "recherche « {$terme} »");
        }
    }

    public function test_les_comptes_se_trouvent_sans_accents_ni_majuscules(): void
    {
        $admin = User::factory()->admin()->create(['name' => 'Admin']);
        User::factory()->proprietaire()->create(['name' => 'Petit Paradis']);
        User::factory()->client()->create(['name' => 'Ndèye Fall']);

        foreach (['PARADIS' => 'Petit Paradis', 'ndeye' => 'Ndèye Fall', 'NDÈYE' => 'Ndèye Fall'] as $terme => $attendu) {
            $noms = collect($this->actingAs($admin, 'sanctum')
                ->getJson('/api/admin/utilisateurs?recherche='.urlencode($terme))
                ->assertOk()->json('data'))->pluck('name');

            $this->assertSame([$attendu], $noms->all(), "recherche « {$terme} »");
        }
    }
}
