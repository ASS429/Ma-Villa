<?php

namespace Tests\Feature;

use App\Models\DemandeService;
use App\Models\Logement;
use App\Models\Paiement;
use App\Models\Reglement;
use App\Models\Remboursement;
use App\Models\Reservation;
use App\Models\Reversement;
use App\Models\Tarif;
use App\Models\Temoin;
use App\Models\User;
use App\Models\Villa;
use App\Notifications\ComptesAVerifier;
use App\Services\ControleDesComptes;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * Le contrôle nocturne des comptes : chaque règle est essayée avec une donnée
 * volontairement fausse, et le silence est vérifié sur des comptes justes.
 */
class ControleDesComptesTest extends TestCase
{
    use RefreshDatabase;

    private Logement $logement;

    private Tarif $tarif;

    private int $decalage = 0;

    protected function setUp(): void
    {
        parent::setUp();
        $villa = Villa::factory()->validee()->create(['user_id' => User::factory()->proprietaire()->create()->id]);
        $this->logement = Logement::create([
            'villa_id' => $villa->id, 'nom' => 'Suite', 'type' => 'villa_entiere', 'capacite' => 4, 'disponible' => true,
        ]);
        $this->tarif = Tarif::create([
            'logement_id' => $this->logement->id, 'type_tarif' => 'nuitee',
            'prix' => 100000, 'avec_clim' => false, 'avec_buffet' => false,
        ]);
    }

    /** Un séjour payé 100 000 F, dont 10 000 de commission. Jamais deux aux mêmes dates. */
    private function paye(array $paiement = [], array $reservation = []): Paiement
    {
        $debut = now()->addDays(10 + 10 * $this->decalage++);
        $sejour = Reservation::create([
            'user_id' => User::factory()->client()->create()->id,
            'logement_id' => $this->logement->id, 'tarif_id' => $this->tarif->id,
            'date_debut' => $debut->toDateString(), 'date_fin' => $debut->copy()->addDays(3)->toDateString(),
            'nb_personnes' => 2, 'montant_total' => 100000, 'statut' => 'confirmee',
        ]);
        $sejour->forceFill($reservation)->save();

        $p = new Paiement(['reservation_id' => $sejour->id, 'methode' => 'wave']);
        $p->forceFill([
            'montant' => 100000, 'commission' => 10000, 'montant_proprietaire' => 90000,
            'taux_commission' => 0.1, 'statut' => 'reussi', 'paye_le' => now(), ...$paiement,
        ])->save();

        return $p;
    }

    private function recu(int $rang, array $champs): Reglement
    {
        $r = new Reglement(['moyen' => 'wave', 'recu_le' => now()->toDateString()]);
        $r->forceFill([
            'annee' => 2026, 'rang' => $rang, 'numero' => Reglement::numero(2026, $rang), 'cle' => str_repeat('a', 39).$rang,
            'montant' => 100000, 'client_nom' => 'Client', 'langue' => 'fr', 'statut' => 'valide', 'createur_nom' => 'Essai', ...$champs,
        ])->save();

        return $r;
    }

    private function versement(float $montant, string $statut = 'manuel'): Reversement
    {
        return Reversement::create([
            'user_id' => $this->logement->villa->user_id, 'beneficiaire_nom' => 'Propriétaire',
            'montant' => $montant, 'methode' => 'wave', 'statut' => $statut,
        ]);
    }

    private function rembourse(Paiement $p, float $montant): void
    {
        $r = new Remboursement([
            'paiement_id' => $p->id, 'reservation_id' => $p->reservation_id, 'impute_a' => 'client',
            'commission_rendue' => false, 'motif' => 'Le client renonce à son séjour.',
        ]);
        $r->montant = $montant;
        $r->a_recuperer_proprietaire = 0;
        $r->save();
    }

    /** Un seul écart, qui dit ce qu'on attend. */
    private function attend(string $extrait): void
    {
        $ecarts = array_column(ControleDesComptes::ecarts(), 'texte');
        $this->assertCount(1, $ecarts, implode("\n", $ecarts));
        $this->assertStringContainsString($extrait, $ecarts[0]);
    }

    public function test_des_comptes_justes_ne_disent_rien(): void
    {
        // Payé en ligne, versé au propriétaire.
        $verse = $this->paye();
        $verse->forceFill(['reversement_id' => $this->versement(90000)->id])->save();

        // Reçu à la main en deux fois.
        $aLaMain = $this->paye(['hors_ligne' => true]);
        $this->recu(1, ['reservation_id' => $aLaMain->reservation_id, 'montant' => 60000]);
        $this->recu(2, ['reservation_id' => $aLaMain->reservation_id, 'montant' => 40000]);
        $this->recu(3, ['reservation_id' => $aLaMain->reservation_id, 'statut' => 'annule']);

        // Le client a renoncé : la moitié de la part lui est rendue.
        $renonce = $this->paye(
            ['part_avant_remboursement' => 90000, 'montant_proprietaire' => 45000, 'rendu_au_client' => 45000],
            ['statut' => 'annulee'],
        );
        $this->rembourse($renonce, 45000);

        // Une annulation que personne n'a encore tranchée.
        $this->paye([], ['annulation_demandee_le' => now()]);
        $this->paye([], ['statut' => 'annulee', 'annulation_demandee_le' => now()]);

        // Les associés ont reçu leur part.
        $this->paye(['circuit' => 'associe', 'part_passetemps' => 1000, 'transmis_le' => now(), 'transmis_montant' => 99000]);

        $this->assertSame([], ControleDesComptes::ecarts());
    }

    public function test_les_parts_font_le_montant(): void
    {
        $this->paye(['montant_proprietaire' => 80000]);
        $this->attend('ne font pas le montant payé');
    }

    public function test_un_paiement_recu_confirme_le_sejour(): void
    {
        $this->paye([], ['statut' => 'en_attente']);
        $this->attend('payé, mais le séjour n’est pas confirmé');
    }

    public function test_un_sejour_annule_et_paye_attend_une_decision(): void
    {
        $this->paye([], ['statut' => 'annulee']);
        $this->attend('payé puis annulé, sans décision de remboursement');
    }

    public function test_les_recus_font_le_montant_encaisse(): void
    {
        $p = $this->paye(['hors_ligne' => true]);
        $this->recu(1, ['reservation_id' => $p->reservation_id, 'montant' => 70000]);
        $this->attend('les reçus et le paiement ne concordent pas');
    }

    public function test_un_trajet_encaisse_a_son_recu(): void
    {
        $d = new DemandeService;
        $d->forceFill([
            'prestation' => 'trajet_villes', 'personnes' => 2, 'lieu' => 'Thiès', 'nom' => 'Client', 'telephone' => '770000000',
            'statut' => 'traitee', 'date_service' => now()->toDateString(), 'montant_encaisse' => 35000, 'part_prestataire' => 30000, 'encaisse_le' => now(),
        ])->save();
        $this->attend('n’a pas le reçu correspondant');
    }

    public function test_un_versement_vaut_la_somme_de_ses_paiements(): void
    {
        $p = $this->paye();
        $p->forceFill(['reversement_id' => $this->versement(95000)->id])->save();
        $this->attend('ne correspond pas aux séjours qu’il règle');
    }

    public function test_un_versement_echoue_ne_garde_aucun_paiement(): void
    {
        $p = $this->paye();
        $p->forceFill(['reversement_id' => $this->versement(90000, 'echoue')->id])->save();
        $this->attend('rattachée à un versement échoué');
    }

    public function test_la_meme_part_ne_part_pas_deux_fois(): void
    {
        $p = $this->paye(['transmis_le' => now(), 'transmis_montant' => 90000]);
        $p->forceFill(['reversement_id' => $this->versement(90000)->id])->save();
        $this->attend('versé au propriétaire et transmis aux associés');
    }

    public function test_on_ne_rend_pas_plus_que_recu(): void
    {
        $p = $this->paye([], ['statut' => 'annulee']);
        $this->rembourse($p, 100000);
        $this->rembourse($p, 20000);
        $this->attend('a rendu plus que reçu');
    }

    public function test_une_part_reduite_a_son_remboursement(): void
    {
        $this->paye(['part_avant_remboursement' => 90000, 'montant_proprietaire' => 45000]);
        $this->attend('réduite sans remboursement enregistré');
    }

    public function test_les_numeros_de_recu_se_suivent(): void
    {
        $p = $this->paye(['hors_ligne' => true, 'montant' => 100000]);
        $this->recu(1, ['reservation_id' => $p->reservation_id]);
        $this->recu(3, ['reservation_id' => $p->reservation_id, 'statut' => 'annule']);
        $this->attend('Il manque 1 reçu dans la suite de 2026');
    }

    public function test_deux_sejours_ne_se_chevauchent_pas(): void
    {
        $a = $this->paye()->reservation;
        $b = $this->paye()->reservation;
        $b->update(['date_debut' => $a->date_debut, 'date_fin' => $a->date_fin]);
        $this->attend('occupent le même logement aux mêmes dates');

        $b->update(['statut' => 'annulee', 'annulation_demandee_le' => now()]);
        $this->assertSame([], ControleDesComptes::ecarts());
    }

    public function test_un_double_encaissement_est_marque(): void
    {
        $p = $this->paye();
        foreach (['JETON-A', 'JETON-B'] as $jeton) {
            $p->tentatives()->create(['token_paydunya' => $jeton, 'methode' => 'wave', 'telephone_payeur' => '770000000', 'montant' => 100000, 'statut' => 'reussi']);
        }
        $this->attend('payé deux fois sans être signalé');

        $p->tentatives()->latest('id')->first()->update(['en_double' => true]);
        $this->assertSame([], ControleDesComptes::ecarts());
    }

    public function test_on_ne_doit_pas_plus_que_ce_qu_on_tient(): void
    {
        // La part dépasse le montant reçu : la règle des parts et celle des fonds parlent.
        $this->paye(['montant' => 50000, 'commission' => 0]);
        $textes = implode("\n", array_column(ControleDesComptes::ecarts(), 'texte'));
        $this->assertStringContainsString('dépasse ce qui a été encaissé', $textes);
    }

    public function test_la_commande_garde_les_ecarts_et_previent_une_seule_fois(): void
    {
        Notification::fake();
        $admin = User::factory()->admin()->create();
        $p = $this->paye(['montant_proprietaire' => 80000]);

        $this->artisan('passetemps:verifier-les-comptes')->assertFailed();
        $this->artisan('passetemps:verifier-les-comptes')->assertFailed();

        Notification::assertSentToTimes($admin, ComptesAVerifier::class, 1);
        $ligne = collect($this->actingAs($admin, 'sanctum')->getJson('/api/admin/attentes')->json('lignes'))
            ->firstWhere('cle', 'comptes_0');
        $this->assertSame('urgent', $ligne['gravite']);
        $this->assertStringContainsString('ne font pas le montant payé', $ligne['detail']);

        // Corrigé, puis relu depuis la console : la ligne s'en va.
        $p->forceFill(['montant_proprietaire' => 90000])->save();
        $this->actingAs($admin, 'sanctum')->postJson('/api/admin/comptes/verifier')->assertOk()->assertJson(['ecarts' => 0]);
        $this->assertSame([], Temoin::find('comptes')->detail);
        $this->assertNotContains('comptes_0', array_column(
            $this->actingAs($admin, 'sanctum')->getJson('/api/admin/attentes')->json('lignes'), 'cle'));
    }

    public function test_le_controle_n_ecrit_rien_dans_les_comptes(): void
    {
        $this->paye(['montant_proprietaire' => 80000]);
        $ecritures = [];
        DB::listen(function ($q) use (&$ecritures) {
            if (! str_starts_with(strtolower($q->sql), 'select')) {
                $ecritures[] = $q->sql;
            }
        });
        ControleDesComptes::ecarts();
        $this->assertSame([], $ecritures);
    }
}
