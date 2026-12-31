<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Les erreurs de formulaire sont en français, même sans `APP_LOCALE`.
 *
 * 31 octobre 2026 : la production n'avait pas la variable, et le code
 * prenait l'anglais par défaut. Le `.env` local disait `fr` : rien ne le
 * montrait, ni en local ni dans les tests.
 */
class LangueDesErreursTest extends TestCase
{
    use RefreshDatabase;

    public function test_le_francais_est_la_langue_livree_par_defaut(): void
    {
        $this->assertStringContainsString(
            "env('APP_LOCALE', 'fr')",
            file_get_contents(config_path('app.php')),
        );
    }

    public function test_une_erreur_de_saisie_repond_en_francais(): void
    {
        app()->setLocale('fr');

        $this->postJson('/api/auth/register', ['name' => str_repeat('a', 300)])
            ->assertStatus(422)
            ->assertJsonPath('errors.name.0', 'Le champ nom ne peut contenir plus de 255 caractères.');
    }

    /** Le site écrit « en » quand la page est en anglais ; un appareil anglais n'y suffit pas. */
    public function test_une_page_en_anglais_recoit_ses_refus_en_anglais(): void
    {
        $envoyer = fn (string $langue) => $this->withHeaders(['Accept-Language' => $langue])
            ->postJson('/api/auth/login', ['identifiant' => 'inconnu@exemple.sn', 'password' => 'x']);

        $envoyer('en')->assertStatus(422)
            ->assertJsonPath('errors.identifiant.0', 'This email address and password do not match.')
            ->assertJsonPath('message', 'This email address and password do not match.');
        $envoyer('en-US,en;q=0.9')->assertJsonPath('errors.identifiant.0', 'Cette adresse et ce mot de passe ne correspondent pas.');
    }

    public function test_les_nombres_et_les_noms_de_champs_suivent(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', ['identifiant' => 'inconnu@exemple.sn', 'password' => 'x']);
        }
        $this->withHeaders(['Accept-Language' => 'en'])
            ->postJson('/api/auth/login', ['identifiant' => 'inconnu@exemple.sn', 'password' => 'x'])
            ->assertStatus(422)->assertJsonPath('errors.identifiant.0', fn ($m) => (bool) preg_match('/^Too many attempts\. Try again in \d+ seconds\.$/', $m));

        $this->withHeaders(['Accept-Language' => 'en'])->postJson('/api/auth/login', ['password' => 'x'])
            ->assertStatus(422)->assertJsonPath('errors.identifiant.0', fn ($m) => str_contains($m, 'email or phone number') && ! str_contains($m, 'champ'));
    }

    /** Une phrase changée dans un contrôleur sans sa traduction repasserait en français. */
    public function test_chaque_phrase_traduite_existe_encore_dans_le_code(): void
    {
        $code = '';
        foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(app_path())) as $f) {
            $code .= $f->getExtension() === 'php' ? str_replace("\\'", "'", file_get_contents($f)) : '';
        }

        foreach (json_decode(file_get_contents(lang_path('en.json')), true) as $francais => $anglais) {
            foreach (explode(':n', $francais) as $morceau) {
                $this->assertStringContainsString(trim($morceau), $code, "« {$francais} » n'est plus écrite nulle part.");
            }
            $this->assertSame(substr_count($francais, ':n'), substr_count($anglais, ':n'));
        }
    }
}
