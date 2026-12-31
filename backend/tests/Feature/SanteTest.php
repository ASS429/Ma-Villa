<?php

namespace Tests\Feature;

use App\Jobs\BattementDeLaFile;
use App\Models\Temoin;
use App\Models\User;
use App\Notifications\ReinitialiserMotDePasse;
use App\Notifications\ReservationMiseAJour;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Ce qui s'arrête sans bruit : les tâches automatiques, la file d'envoi, les messages non partis. */
class SanteTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['push.actif' => false]);
    }

    private function lignes(User $admin): array
    {
        return array_column($this->actingAs($admin, 'sanctum')->getJson('/api/admin/attentes')->json('lignes'), null, 'cle');
    }

    private function echec(string $classe, int $jours = 1): string
    {
        DB::table('failed_jobs')->insert([
            'uuid' => $uuid = (string) Str::uuid(), 'connection' => 'database', 'queue' => 'default',
            'payload' => json_encode(['uuid' => $uuid, 'displayName' => $classe, 'job' => 'Illuminate\\Queue\\CallQueuedHandler@call', 'data' => [], 'attempts' => 3]),
            'exception' => 'Panne', 'failed_at' => now()->subDays($jours),
        ]);

        return $uuid;
    }

    public function test_la_page_de_sante_ne_dit_que_oui_ou_non(): void
    {
        $this->getJson('/api/sante')->assertStatus(503)->assertExactJson(['ok' => false]);

        Temoin::noter('ordonnanceur');
        (new BattementDeLaFile)->handle();
        $this->getJson('/api/sante')->assertOk()->assertExactJson(['ok' => true]);

        $this->travel(11)->minutes();
        $this->getJson('/api/sante')->assertStatus(503);
    }

    public function test_la_console_dit_ce_qui_s_est_arrete(): void
    {
        $admin = User::factory()->admin()->create();
        Temoin::noter('ordonnanceur');
        Temoin::noter('file');
        $this->assertSame([], $this->lignes($admin));

        // Sans ordonnanceur, plus rien ne sonde la file : une seule cause, une seule ligne.
        $this->travel(30)->minutes();
        $this->assertSame(['ordonnanceur'], array_keys($this->lignes($admin)));

        Temoin::noter('ordonnanceur');
        $this->assertSame(['file'], array_keys($this->lignes($admin)));
    }

    public function test_les_messages_non_partis_se_renvoient(): void
    {
        config(['queue.default' => 'database']);
        $admin = User::factory()->admin()->create();
        $this->echec(ReservationMiseAJour::class, 8);
        $this->assertSame([], $this->lignes($admin));

        $recent = $this->echec(ReservationMiseAJour::class);
        $perime = $this->echec(ReinitialiserMotDePasse::class);
        $ligne = $this->lignes($admin)['messages_non_partis'];
        $this->assertSame(2, $ligne['compte']);

        $this->actingAs($admin, 'sanctum')->postJson('/api'.$ligne['geste']['url'])
            ->assertOk()->assertExactJson(['renvoyes' => 1, 'perimes' => 1]);

        // Un lien de mot de passe vit une heure : le renvoyer enverrait un lien mort.
        $this->assertSame([$recent], DB::table('jobs')->pluck('payload')->map(fn ($p) => json_decode($p, true)['uuid'])->all());
        $this->assertDatabaseMissing('failed_jobs', ['uuid' => $perime]);
        $this->assertSame([], $this->lignes($admin));
    }

    public function test_un_journal_se_lit_par_niveau_et_par_requete(): void
    {
        $chemin = tempnam(sys_get_temp_dir(), 'journal');
        config(['logging.channels.stderr.handler_with.stream' => $chemin, 'logging.default' => 'stderr']);

        // L'identifiant donné par l'hébergeur relie toutes les lignes d'une même requête.
        $this->withHeader('X-Railway-Request-Id', 'essai-42')->getJson('/api/sante');
        Log::error('Montant <inattendu>', ['tentative' => 7]);

        $ligne = json_decode(trim(file_get_contents($chemin)), true);
        unset($ligne['time']);
        $this->assertSame(['level' => 'error', 'message' => 'Montant <inattendu>', 'tentative' => 7, 'requete' => 'essai-42'], $ligne);
    }

    public function test_seul_un_administrateur_renvoie_ou_revoit_les_comptes(): void
    {
        $this->actingAs(User::factory()->proprietaire()->create(), 'sanctum');
        $this->postJson('/api/admin/messages/renvoyer')->assertForbidden();
        $this->postJson('/api/admin/comptes/verifier')->assertForbidden();
    }
}
