<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\ConnexionAdministrateur;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

/**
 * Ce qui protège l'API de l'extérieur : ses en-têtes, ses plafonds de débit,
 * et la durée de vie d'une session.
 */
class LimitesEtSessionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_l_api_pose_ses_en_tetes_et_renvoie_sa_racine_vers_le_site(): void
    {
        $this->getJson('/api/configuration')->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'DENY')
            ->assertHeader('Strict-Transport-Security', 'max-age=31536000')
            ->assertHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");

        $this->get('/')->assertRedirect();
    }

    public function test_les_ecritures_d_un_compte_sont_plafonnees_sans_toucher_aux_autres(): void
    {
        $un = User::factory()->create();

        for ($i = 0; $i < 60; $i++) {
            $this->actingAs($un, 'sanctum')->patchJson('/api/auth/profile', ['name' => "Awa {$i}"])->assertOk();
        }

        $this->actingAs($un, 'sanctum')->patchJson('/api/auth/profile', ['name' => 'Awa'])->assertStatus(429);
        // Ses lectures continuent, et le voisin n'y est pour rien.
        $this->actingAs($un, 'sanctum')->getJson('/api/auth/me')->assertOk();
        $this->actingAs(User::factory()->create(), 'sanctum')->patchJson('/api/auth/profile', ['name' => 'Bou'])->assertOk();
    }

    public function test_changer_d_adresse_ip_ne_donne_pas_des_essais_sans_fin(): void
    {
        User::factory()->create(['email' => 'awa@exemple.sn', 'password' => 'le-bon-mot-de-passe']);
        $essai = fn (int $i, string $mot) => $this->withServerVariables(['REMOTE_ADDR' => "41.0.0.{$i}"])
            ->postJson('/api/auth/login', ['identifiant' => 'awa@exemple.sn', 'password' => $mot]);

        for ($i = 1; $i <= 30; $i++) {
            $essai($i, 'mauvais')->assertStatus(422)->assertJsonFragment(['Cette adresse et ce mot de passe ne correspondent pas.']);
        }

        // Trente échecs : même le bon mot de passe attend.
        $this->assertStringContainsString('Trop de tentatives sur ce compte',
            $essai(200, 'le-bon-mot-de-passe')->assertStatus(422)->json('errors.identifiant.0'));
    }

    public function test_une_session_oubliee_s_eteint_et_une_session_utilisee_se_prolonge(): void
    {
        $client = User::factory()->create(['password' => 'motdepasse']);
        $jeton = $this->postJson('/api/auth/login', ['identifiant' => $client->email, 'password' => 'motdepasse'])->json('token');
        $visite = function () use ($jeton) {
            $this->app['auth']->forgetGuards();

            return $this->withToken($jeton)->getJson('/api/auth/me');
        };

        // Revenu tous les cinquante jours, il n'est jamais déconnecté.
        $this->travel(50)->days();
        $visite()->assertOk();
        $this->travel(50)->days();
        $visite()->assertOk();

        $this->travel(61)->days();
        $visite()->assertUnauthorized();
    }

    public function test_un_administrateur_a_une_session_courte_et_sa_connexion_se_voit(): void
    {
        Notification::fake();
        $admin = User::factory()->admin()->create(['password' => 'motdepasse']);
        $collegue = User::factory()->admin()->create();
        $client = User::factory()->create(['password' => 'motdepasse']);

        $this->postJson('/api/auth/login', ['identifiant' => $client->email, 'password' => 'motdepasse'])->assertOk();
        Notification::assertNothingSent();

        $this->postJson('/api/auth/login', ['identifiant' => $admin->email, 'password' => 'motdepasse'])->assertOk();
        Notification::assertSentTo([$admin, $collegue], ConnexionAdministrateur::class);
        $this->assertDatabaseHas('journal_admin', ['action' => 'admin.connexion', 'user_id' => $admin->id]);
        $this->assertEqualsWithDelta(7, now()->diffInDays($admin->tokens()->first()->expires_at), 0.01);
        $this->assertStringContainsString($admin->name,
            (string) (new ConnexionAdministrateur($admin->name, 'Chrome', '41.0.0.1', now()))->toMail($collegue)->render());
    }

    public function test_la_mise_en_ligne_date_les_sessions_ouvertes_sans_deconnecter_personne(): void
    {
        $client = User::factory()->create();
        $admin = User::factory()->admin()->create();
        $client->createToken('ancien');
        $admin->createToken('ancien');
        DB::table('personal_access_tokens')->update(['expires_at' => null]);

        (require database_path('migrations/2026_12_31_000002_date_la_fin_des_sessions.php'))->up();

        $fin = fn (User $u) => now()->diffInDays(PersonalAccessToken::where('tokenable_id', $u->id)->first()->expires_at);
        $this->assertEqualsWithDelta(60, $fin($client), 0.01);
        $this->assertEqualsWithDelta(7, $fin($admin), 0.01);
    }
}
