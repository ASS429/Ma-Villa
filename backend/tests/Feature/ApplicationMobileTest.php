<?php

namespace Tests\Feature;

use App\Models\Paiement;
use App\Models\Reservation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Les requêtes exactes de l'application distribuée en avril 2026 (`mobile/src/screens`).
 * Elle ne se met pas à jour : ce qu'elle envoie doit rester accepté, et ce
 * qu'elle lit rester là. Ne pas « moderniser » ces envois.
 */
class ApplicationMobileTest extends TestCase
{
    use RefreshDatabase;

    /** L'inscription puis la connexion, comme RegisterScreen ; rend l'en-tête du jeton. */
    private function inscrire(string $nom, string $email, string $role): array
    {
        $this->postJson('/api/auth/register', ['name' => $nom, 'email' => $email,
            'password' => 'Baobab-Teranga-77', 'password_confirmation' => 'Baobab-Teranga-77', 'role' => $role])->assertSuccessful();

        $jeton = $this->postJson('/api/auth/login', ['email' => $email, 'password' => 'Baobab-Teranga-77'])
            ->assertOk()->assertJsonPath('user.role', $role)->json('token');

        return ['Authorization' => "Bearer {$jeton}"];
    }

    /** Chaque écran relit son jeton ; les tests, eux, gardent le compte en mémoire. */
    private function appel(string $verbe, string $chemin, array $entetes = [], array $corps = [])
    {
        $this->app['auth']->forgetGuards();

        return $this->json($verbe, "/api{$chemin}", $corps, $entetes);
    }

    public function test_de_l_annonce_au_sejour(): void
    {
        Storage::fake('public');
        config(['reservations.ouvertes' => true]);

        $hote = $this->inscrire('Awa Ndiaye', 'awa@exemple.sn', 'proprietaire');
        $client = $this->inscrire('Moussa Sow', 'moussa@exemple.sn', 'client');
        $admin = ['Authorization' => 'Bearer '.User::factory()->admin()->create()->createToken('mobile')->plainTextToken];

        // NouvelleVillaScreen : l'annonce en une fois, puis les photos.
        $villa = $this->appel('POST', '/villas', $hote, ['nom' => 'Villa Teranga', 'description' => 'Une maison au calme, à deux pas de la plage.',
            'adresse' => 'Route de Ngaparou', 'ville' => 'Saly', 'telephone' => '77 123 45 67', 'latitude' => 14.443, 'longitude' => -17.012])
            ->assertSuccessful()->json('id');
        $this->app['auth']->forgetGuards();
        $url = $this->post('/api/upload', ['file' => UploadedFile::fake()->image('photo_1.jpg', 800, 600)], $hote + ['Accept' => 'application/json'])
            ->assertSuccessful()->json('url');
        $this->appel('POST', "/villas/{$villa}/photos", $hote, ['photos' => [['url' => $url, 'alt' => 'photo_1.jpg', 'ordre' => 0]]])->assertSuccessful();

        // GererVillaScreen : `type`, jamais de catégorie.
        $this->appel('POST', "/villas/{$villa}/logements", $hote, ['nom' => 'Chambre bleue', 'type' => 'chambre', 'capacite' => 2])->assertSuccessful();
        $logement = $this->appel('GET', "/villas/{$villa}", $hote)->assertOk()->json('logements.0.id');
        $this->appel('PUT', "/villas/{$villa}/logements/{$logement}", $hote, ['nom' => 'Chambre bleue', 'type' => 'chambre', 'capacite' => 3])->assertSuccessful();
        $tarif = ['type_tarif' => 'nuitee', 'prix' => 25000, 'avec_clim' => true, 'avec_buffet' => false];
        $this->appel('POST', "/logements/{$logement}/tarifs", $hote, $tarif)->assertSuccessful();
        $tarifId = $this->appel('GET', "/villas/{$villa}", $hote)->json('logements.0.tarifs.0.id');
        $this->appel('PUT', "/logements/{$logement}/tarifs/{$tarifId}", $hote, ['prix' => 30000] + $tarif)->assertSuccessful();
        $this->appel('GET', '/proprietaire/villas', $hote)->assertOk()->assertJsonPath('0.id', $villa);

        // AdminVillasScreen.
        $this->appel('GET', '/admin/villas?statut=en_attente', $admin)->assertOk();
        $this->appel('PATCH', "/admin/villas/{$villa}/statut", $admin, ['statut' => 'validee'])->assertSuccessful();
        $this->appel('PATCH', "/admin/villas/{$villa}/vedette", $admin)->assertSuccessful();

        // VillasScreen et VillaDetailScreen : ce qu'ils affichent sans vérifier.
        $this->appel('GET', '/villas?page=1&ville=Saly&type_logement=chambre')->assertOk()
            ->assertJsonStructure(['data' => [['id', 'nom', 'ville', 'description', 'photos' => [['url']], 'avis', 'vedette', 'prix_min']], 'last_page', 'total'])
            ->assertJsonPath('data.0.id', $villa);
        $this->appel('GET', '/villas?vedette=true')->assertOk()->assertJsonPath('data.0.id', $villa);
        $this->appel('GET', "/villas/{$villa}")->assertOk()
            ->assertJsonStructure(['id', 'nom', 'description', 'adresse', 'ville', 'latitude', 'longitude', 'photos' => [['url', 'alt']],
                'logements' => [['id', 'nom', 'type', 'capacite', 'disponible', 'tarifs' => [['id', 'type_tarif', 'avec_clim', 'avec_buffet', 'prix']]]],
                'avis', 'proprietaire' => ['name']])
            ->assertJsonPath('logements.0.type', 'chambre');

        $this->appel('POST', "/villas/{$villa}/favoris", $client)->assertSuccessful();
        $this->appel('GET', '/favoris', $client)->assertOk()->assertJsonPath('0.villa_id', $villa)
            ->assertJsonStructure([['villa' => ['id', 'nom', 'ville', 'photos', 'avis']]]);
        $this->appel('DELETE', "/villas/{$villa}/favoris", $client)->assertSuccessful();

        // La demande de séjour, puis l'accord du propriétaire.
        $this->appel('POST', '/reservations', $client, ['logement_id' => $logement, 'tarif_id' => $tarifId,
            'date_debut' => now()->addDays(10)->toDateString(), 'date_fin' => now()->addDays(12)->toDateString(), 'nb_personnes' => 2])->assertSuccessful();
        $sejour = $this->appel('GET', '/reservations', $client)->assertOk()
            ->assertJsonStructure([['id', 'statut', 'date_debut', 'date_fin', 'nb_personnes', 'montant_total', 'logement' => ['nom', 'villa' => ['nom']], 'tarif' => ['type_tarif']]])
            ->json('0.id');
        $this->appel('GET', '/reservations', $hote)->assertOk()->assertJsonPath('0.client.name', 'Moussa Sow');
        $this->appel('PATCH', "/reservations/{$sejour}/statut", $hote, ['statut' => 'confirmee'])->assertSuccessful();

        // L'avis, une fois le séjour réglé et passé.
        Reservation::findOrFail($sejour)->update(['date_debut' => now()->subDays(5)->toDateString(), 'date_fin' => now()->subDays(3)->toDateString()]);
        (new Paiement(['reservation_id' => $sejour, 'methode' => 'wave', 'montant' => 60000, 'statut' => 'reussi']))->save();
        $this->appel('POST', '/avis', $client, ['villa_id' => $villa, 'note' => 5, 'commentaire' => 'Très bon accueil.'])->assertSuccessful();
        $this->appel('GET', "/villas/{$villa}")->assertJsonStructure(['avis' => [['id', 'note', 'commentaire', 'client' => ['name'], 'created_at']]]);
        $this->appel('GET', '/admin/avis', $admin)->assertOk();
        $this->appel('GET', '/admin/utilisateurs', $admin)->assertOk();
    }

    /** Réservations fermées, comme aujourd'hui : l'application n'affiche que `message`. */
    public function test_un_refus_porte_toujours_un_message_lisible(): void
    {
        config(['reservations.ouvertes' => false]);
        $client = $this->inscrire('Moussa Sow', 'moussa@exemple.sn', 'client');

        $reponse = $this->appel('POST', '/reservations', $client, ['logement_id' => 1, 'tarif_id' => 1, 'date_debut' => '2027-08-10', 'date_fin' => '2027-08-12', 'nb_personnes' => 1]);

        $this->assertGreaterThanOrEqual(400, $reponse->status());
        $this->assertNotEmpty($reponse->json('message'));
    }

    public function test_le_profil(): void
    {
        $client = $this->inscrire('Moussa Sow', 'moussa@exemple.sn', 'client');

        // L'application range la réponse telle quelle comme compte connecté.
        $this->appel('PATCH', '/auth/profile', $client, ['name' => 'Moussa Sow Diouf'])->assertOk()
            ->assertJsonStructure(['id', 'name', 'email', 'role']);
        // Le numéro sert à se connecter : il exige désormais le mot de passe, que
        // l'application ne demande pas. Elle affiche alors la première erreur.
        $this->assertNotEmpty($this->appel('PATCH', '/auth/profile', $client, ['name' => 'Moussa Sow', 'phone' => '77 123 45 67'])
            ->assertStatus(422)->json('errors.current_password.0'));
        $this->appel('PATCH', '/auth/profile', $client, ['current_password' => 'Baobab-Teranga-77',
            'password' => 'Fromager-Teranga-78', 'password_confirmation' => 'Fromager-Teranga-78'])->assertOk();
        $this->appel('POST', '/auth/logout', $client)->assertSuccessful();
    }
}
