<?php

use App\Services\Ville;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Applique aux annonces existantes les noms d'usage de `Ville::QUARTIERS` :
 * au 17 décembre 2026, « Bambara » → « Saly Bambara » et « Velingara » →
 * « Saly Velingara » à Saly (une annonce chacun, l'autre graphie en avait
 * une aussi), « Dixieme » → « Dixième » à Thiès (deux annonces).
 *
 * Les positions sur la carte ne bougent pas : elles sont posées une fois.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (DB::table('villas')->whereNotNull('quartier')->orderBy('id')->get(['id', 'ville', 'quartier']) as $villa) {
            $propre = Ville::quartierPropre($villa->quartier, $villa->ville);

            if ($propre !== $villa->quartier) {
                DB::table('villas')->where('id', $villa->id)->update(['quartier' => $propre, 'updated_at' => now()]);
            }
        }
    }

    public function down(): void {}
};
