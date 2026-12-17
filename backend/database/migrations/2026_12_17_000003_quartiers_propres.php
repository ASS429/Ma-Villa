<?php

use App\Services\Ville;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Aligne les quartiers déjà saisis sur `Ville::quartierPropre()` : une
 * capitale à chaque mot, et plus de quartier qui répète la ville. Au
 * 17 décembre 2026 : « Thies » à Thiès (7 annonces), « Saly » à Saly (3),
 * « Dakar », « Keur massar » → vides ; « Malika plage », « Petit mbao »,
 * « Saly carrefour »… → capitales.
 *
 * Rien d'autre n'est retiré : « Saly Carrefour » est un vrai nom de lieu, et
 * la clé qui place l'annonce sur la carte (`PositionApprochee`, qui compare
 * en minuscules — les positions ne bougent pas).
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
