<?php

namespace Tests\Feature;

use App\Models\Temoin;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** La copie quotidienne de la base : chiffrée, ailleurs, et relisible avec la seule clé privée. */
class SauvegardeTest extends TestCase
{
    use RefreshDatabase;

    private string $dossier;

    protected function setUp(): void
    {
        parent::setUp();
        if (! extension_loaded('sodium')) {
            $this->markTestSkipped('Extension sodium absente de ce poste.');
        }
        $this->dossier = sys_get_temp_dir().DIRECTORY_SEPARATOR.uniqid('sauvegarde');
        mkdir($this->dossier);
        Storage::fake('sauvegardes');
        config(['filesystems.disks.sauvegardes.bucket' => 'essai']);
    }

    protected function tearDown(): void
    {
        if (isset($this->dossier)) {
            array_map('unlink', glob($this->dossier.'/*'));
            rmdir($this->dossier);
        }
        parent::tearDown();
    }

    /** Fait une paire, pose la clé publique et rend le chemin de la clé privée. */
    private function cles(): string
    {
        $fichier = $this->dossier.'/cle-privee.txt';
        $this->artisan('passetemps:cles-de-sauvegarde', ['fichier' => $fichier])->assertSuccessful();
        config(['sauvegarde.cle_publique' => base64_encode(sodium_crypto_box_publickey(base64_decode(file_get_contents($fichier))))]);

        return $fichier;
    }

    public function test_la_base_part_chiffree_et_se_rouvre(): void
    {
        Process::fake(['*' => Process::result(output: 'PGDMP les comptes')]);
        $cle = $this->cles();
        $this->travelTo('2027-01-15 02:30:00');

        $this->artisan('passetemps:sauvegarder-la-base')->assertSuccessful();

        Storage::disk('sauvegardes')->assertExists(['quotidiennes/2027-01-15.dump.scelle', 'mensuelles/2027-01.dump.scelle']);
        $scelle = Storage::disk('sauvegardes')->get('quotidiennes/2027-01-15.dump.scelle');
        $this->assertStringNotContainsString('les comptes', $scelle);
        $this->assertNotNull(Temoin::find('sauvegarde'));

        file_put_contents($this->dossier.'/copie.dump.scelle', $scelle);
        $this->artisan('passetemps:ouvrir-une-sauvegarde', ['copie' => $this->dossier.'/copie.dump.scelle', 'cle' => $cle])->assertSuccessful();
        $this->assertStringStartsWith('PGDMP les comptes', file_get_contents($this->dossier.'/copie.dump'));
    }

    public function test_la_copie_du_mois_ne_se_refait_pas(): void
    {
        Process::fake(['*' => Process::result(output: 'PGDMP jour deux')]);
        $this->cles();
        $this->travelTo('2027-01-16 02:30:00');
        Storage::disk('sauvegardes')->put('mensuelles/2027-01.dump.scelle', 'premiere');

        $this->artisan('passetemps:sauvegarder-la-base')->assertSuccessful();

        $this->assertSame('premiere', Storage::disk('sauvegardes')->get('mensuelles/2027-01.dump.scelle'));
    }

    public function test_le_mot_de_passe_ne_passe_pas_dans_la_commande(): void
    {
        Process::fake(['*' => Process::result(output: 'PGDMP')]);
        $this->cles();
        config(['database.connections.pgsql.password' => 'mot-de-passe-secret']);

        $this->artisan('passetemps:sauvegarder-la-base')->assertSuccessful();

        Process::assertRan(fn ($p) => ! str_contains(implode(' ', (array) $p->command), 'mot-de-passe-secret')
            && $p->environment['PGPASSWORD'] === 'mot-de-passe-secret');
    }

    public function test_un_echec_ne_compte_pas_comme_une_sauvegarde(): void
    {
        $this->cles();

        Process::fake(['*' => Process::result(errorOutput: 'connexion refusée', exitCode: 1)]);
        $this->artisan('passetemps:sauvegarder-la-base')->assertFailed();

        $this->assertSame([], Storage::disk('sauvegardes')->allFiles());
        $this->assertNull(Temoin::find('sauvegarde'));
    }

    public function test_une_sortie_qui_n_est_pas_une_base_est_refusee(): void
    {
        $this->cles();
        Process::fake(['*' => Process::result(output: '')]);

        $this->artisan('passetemps:sauvegarder-la-base')->assertFailed();
        $this->assertSame([], Storage::disk('sauvegardes')->allFiles());
    }

    public function test_sans_reglage_la_commande_ne_fait_rien(): void
    {
        Process::fake();
        config(['sauvegarde.cle_publique' => null]);

        $this->artisan('passetemps:sauvegarder-la-base')->assertSuccessful();
        Process::assertNothingRan();
    }

    public function test_la_cle_privee_ne_s_ecrit_ni_dans_le_depot_ni_sur_une_autre(): void
    {
        $this->artisan('passetemps:cles-de-sauvegarde', ['fichier' => base_path('cle.txt')])->assertFailed();
        $this->assertFileDoesNotExist(base_path('cle.txt'));

        $cle = $this->cles();
        $avant = file_get_contents($cle);
        $this->artisan('passetemps:cles-de-sauvegarde', ['fichier' => $cle])->assertFailed();
        $this->assertSame($avant, file_get_contents($cle));
    }

    public function test_la_console_dit_quand_la_base_n_est_plus_sauvegardee(): void
    {
        $admin = User::factory()->admin()->create();
        $ligne = fn () => collect($this->actingAs($admin, 'sanctum')->getJson('/api/admin/attentes')->json('lignes'))->firstWhere('cle', 'sauvegarde');

        // Un poste de développement n'a rien à sauvegarder.
        $this->assertNull($ligne());

        $this->app['env'] = 'production';
        config(['sauvegarde.cle_publique' => null]);
        $this->assertSame('action', $ligne()['gravite']);

        config(['sauvegarde.cle_publique' => 'x']);
        $this->assertSame('urgent', $ligne()['gravite']);

        Temoin::noter('sauvegarde');
        $this->assertNull($ligne());

        $this->travel(37)->hours();
        $this->assertSame('urgent', $ligne()['gravite']);
    }
}
