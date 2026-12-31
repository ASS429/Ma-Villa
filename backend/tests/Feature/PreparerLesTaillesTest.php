<?php

namespace Tests\Feature;

use App\Models\Photo;
use App\Models\Villa;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Les petites versions des photos : 480 et 960 px, à côté de l'originale. */
class PreparerLesTaillesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        if (! function_exists('imagewebp')) {
            $this->markTestSkipped('GD absente, ou construite sans WebP.');
        }
        config(['filesystems.media' => 'public']);
        Storage::fake('public');
    }

    private function photo(string $nom, ?int $largeur = null, int $hauteur = 0, ?string $url = null): Photo
    {
        if ($largeur) {
            ob_start();
            imagejpeg(imagecreatetruecolor($largeur, $hauteur));
            Storage::disk('public')->put("uploads/{$nom}", (string) ob_get_clean());
        }

        return Photo::create([
            'photoable_type' => Villa::class, 'photoable_id' => Villa::factory()->create()->id,
            'url' => $url ?? Storage::disk('public')->url("uploads/{$nom}"), 'ordre' => 0,
        ]);
    }

    public function test_les_deux_versions_sont_rangees_a_cote_de_l_originale(): void
    {
        $photo = $this->photo('grande.jpg', 1600, 1200);
        $jumelle = $this->photo('grande.jpg');
        $etroite = $this->photo('etroite.jpg', 600, 900);

        $this->artisan('passetemps:preparer-les-tailles')->assertSuccessful();

        $disque = Storage::disk('public');
        foreach ([['grande', 480, 360], ['grande', 960, 720], ['etroite', 480, 720], ['etroite', 960, 900]] as [$nom, $taille, $hauteur]) {
            $infos = getimagesizefromstring($disque->get("uploads/{$nom}.jpg.{$taille}.webp"));
            $this->assertSame('image/webp', $infos['mime']);
            $this->assertSame($hauteur, $infos[1], "{$nom}, version {$taille}");
        }
        $this->assertTrue($photo->fresh()->tailles);
        $this->assertTrue($jumelle->fresh()->tailles, 'La même image sur une autre ligne n’est pas à refaire.');
        $this->assertTrue($etroite->fresh()->tailles);
    }

    public function test_ce_qui_ne_se_reduit_pas_est_marque_et_n_est_pas_repris(): void
    {
        Storage::disk('public')->put('uploads/visite.mp4', 'film');
        Storage::disk('public')->put('uploads/abimee.jpg', 'pas une image');
        $photos = [
            $this->photo('visite.mp4'), $this->photo('abimee.jpg'), $this->photo('absente.jpg'),
            $this->photo('', url: 'https://ailleurs.example/x.jpg'),
        ];

        $this->artisan('passetemps:preparer-les-tailles')
            ->expectsOutputToContain('0 photo(s) prête(s), 4 sans petite version possible, 0 échec(s).')->assertSuccessful();
        foreach ($photos as $photo) {
            $this->assertFalse($photo->fresh()->tailles);
        }
        $this->artisan('passetemps:preparer-les-tailles')->expectsOutputToContain('0 photo(s) prête(s), 0 sans')->assertSuccessful();
    }

    public function test_les_petites_versions_vivent_et_partent_avec_leur_photo(): void
    {
        $this->photo('montree.jpg', 800, 600);
        $this->photo('oubliee.jpg', 800, 600);
        $this->artisan('passetemps:preparer-les-tailles')->assertSuccessful();
        Photo::where('url', 'like', '%oubliee%')->delete();
        $this->travel(3)->days();

        $this->artisan('passetemps:nettoyer-les-orphelins', ['--appliquer' => true])->assertSuccessful();

        $this->assertEqualsCanonicalizing(
            ['uploads/montree.jpg', 'uploads/montree.jpg.480.webp', 'uploads/montree.jpg.960.webp'],
            Storage::disk('public')->allFiles('uploads'),
        );
    }

    public function test_le_site_sait_quelles_photos_ont_leurs_petites_versions(): void
    {
        $photo = $this->photo('ville.jpg', 800, 600);
        $photo->photoable->update(['statut' => 'validee', 'ville' => 'Saly']);
        $this->artisan('passetemps:preparer-les-tailles')->assertSuccessful();

        $this->getJson('/api/destinations')->assertOk()->assertJsonPath('0.photo_tailles', true);
        $this->getJson("/api/villas/{$photo->photoable_id}")->assertOk()->assertJsonPath('photos.0.tailles', true);
    }
}
