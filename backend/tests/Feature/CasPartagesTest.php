<?php

namespace Tests\Feature;

use App\Models\Logement;
use App\Models\Reservation;
use App\Models\Tarif;
use App\Models\User;
use App\Models\Villa;
use App\Services\PrixSejour;
use App\Services\Telephone;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Les calculs que le site refait pour les annoncer : voir `tests/cas/LISEZ-MOI.md`. */
class CasPartagesTest extends TestCase
{
    use RefreshDatabase;

    private static function cas(string $fichier): array
    {
        return json_decode(file_get_contents(__DIR__."/../cas/{$fichier}.json"), true, flags: JSON_THROW_ON_ERROR);
    }

    public function test_le_prix_d_un_sejour(): void
    {
        foreach (self::cas('prix-sejour') as $c) {
            $tarif = new Tarif(['type_tarif' => $c['type'], 'prix' => $c['prix'],
                'prix_semaine' => $c['prix_semaine'] ?? null, 'prix_mois' => $c['prix_mois'] ?? null]);

            $this->assertSame(
                array_intersect_key($c, array_flip(['unites', 'montant', 'sans_reduction', 'prix_applique'])),
                PrixSejour::pour($tarif, $c['du'], $c['au']), $c['cas']);
        }
    }

    public function test_un_numero_de_telephone(): void
    {
        foreach (self::cas('telephone') as $c) {
            $this->assertSame($c['chiffres'], Telephone::chiffres($c['saisie']), $c['saisie']);
            $this->assertSame($c['local'], Telephone::local($c['saisie']), $c['saisie']);
        }
    }

    public function test_des_dates_deja_prises(): void
    {
        $villa = Villa::create(['user_id' => User::factory()->proprietaire()->create()->id, 'nom' => 'Villa',
            'adresse' => 'Route', 'ville' => 'Saly', 'statut' => 'validee']);

        foreach (self::cas('dates-prises') as $c) {
            $logement = Logement::create(['villa_id' => $villa->id, 'nom' => $c['cas'], 'type' => 'chambre',
                'capacite' => 2, 'disponible' => true, 'jour_de_battement' => $c['battement'] ?? false]);
            $tarif = Tarif::create(['logement_id' => $logement->id, 'type_tarif' => $c['pris'], 'prix' => 50000]);
            // Le séjour déjà pris court toujours du 10 au 12 août.
            Reservation::create(['user_id' => $villa->user_id, 'logement_id' => $logement->id, 'tarif_id' => $tarif->id,
                'date_debut' => '2026-08-10', 'date_fin' => '2026-08-12', 'nb_personnes' => 1, 'montant_total' => 1, 'statut' => 'confirmee']);

            $pris = Reservation::where('logement_id', $logement->id)->bloquante()->chevauchant(
                sprintf('2026-08-%02d', $c['du']), sprintf('2026-08-%02d', $c['au']), $c['demande'] === 'nuitee')->exists();

            $this->assertSame($c['libre'], ! $pris, $c['cas']);
        }
    }
}
