<?php

namespace Tests\Feature;

use App\Models\Categorie;
use App\Models\Villa;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Les cartes de types de logement de l'accueil (15 décembre 2026) : un nombre
 * d'annonces et une photo, et rien pour une catégorie sans annonce publiée.
 */
class CategoriesVitrineTest extends TestCase
{
    use RefreshDatabase;

    private function annonce(string $cle, bool $publiee = true, ?string $photo = null): Villa
    {
        $villa = $publiee ? Villa::factory()->validee()->create() : Villa::factory()->create(['statut' => 'en_attente']);
        $villa->logements()->create([
            'type' => 'chambre', 'categorie_id' => Categorie::where('cle', $cle)->value('id'),
            'nom' => 'Le logement', 'capacite' => 2, 'disponible' => true,
        ]);
        if ($photo) {
            $villa->photos()->create(['url' => $photo, 'ordre' => 0]);
        }

        return $villa;
    }

    public function test_chaque_carte_porte_le_nombre_d_annonces_publiees_et_une_photo(): void
    {
        $this->annonce('chambre', photo: '/storage/uploads/une-chambre.jpg');
        $this->annonce('chambre');
        // Une annonce en attente n'est pas une offre : ni comptée, ni montrée.
        $this->annonce('chambre', publiee: false, photo: '/storage/uploads/en-attente.jpg');

        $cartes = collect($this->getJson('/api/categories/vitrine')->assertOk()->json());
        $chambre = $cartes->firstWhere('cle', 'chambre');

        $this->assertSame(2, $chambre['nb']);
        $this->assertSame('/storage/uploads/une-chambre.jpg', $chambre['photo']);
    }

    public function test_une_categorie_sans_annonce_publiee_n_a_pas_de_carte(): void
    {
        $this->annonce('studio', publiee: false);
        $this->annonce('auberge');

        $cles = collect($this->getJson('/api/categories/vitrine')->assertOk()->json())->pluck('cle');

        $this->assertNotContains('studio', $cles);
        $this->assertContains('auberge', $cles);
    }

    /** Ce nombre ouvre la page « Chambres à louer à Saly » : la liste doit le tenir. */
    public function test_chaque_ville_compte_ses_types_comme_la_liste_les_montre(): void
    {
        foreach (range(1, 3) as $_) {
            $this->annonce('chambre')->update(['ville' => 'Saly']);
        }
        $this->annonce('studio')->update(['ville' => 'Saly']);
        $this->annonce('studio', publiee: false)->update(['ville' => 'Saly']);
        $this->annonce('studio')->update(['ville' => 'Thiès']);

        // Deux chambres dans la même annonce : une seule annonce.
        $saly = Villa::where('ville', 'Saly')->first();
        $saly->logements()->create([
            'type' => 'chambre', 'categorie_id' => Categorie::where('cle', 'chambre')->value('id'),
            'nom' => 'La seconde', 'capacite' => 2, 'disponible' => true,
        ]);

        $villes = collect($this->getJson('/api/destinations')->assertOk()->json())->keyBy('ville');

        $this->assertSame([['cle' => 'chambre', 'nb' => 3], ['cle' => 'studio', 'nb' => 1]], $villes['Saly']['types']);
        $this->assertSame([['cle' => 'studio', 'nb' => 1]], $villes['Thiès']['types']);

        foreach ($villes['Saly']['types'] as $type) {
            $this->assertSame($type['nb'], $this->getJson('/api/villas?ville=Saly&categorie='.$type['cle'])->assertOk()->json('total'));
        }
    }
}
