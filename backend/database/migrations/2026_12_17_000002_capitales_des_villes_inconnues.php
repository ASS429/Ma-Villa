<?php

use App\Services\Ville;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Une capitale à chaque mot des villes que la liste de référence ne connaît
 * pas (`Ville::capitales()`). Au 17 décembre 2026, une seule annonce :
 * « Keur massar » → « Keur Massar ». Les villes connues sont déjà écrites
 * ainsi et ne bougent pas.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (DB::table('villas')->whereNotNull('ville')->distinct()->pluck('ville') as $ville) {
            $propre = Ville::capitales($ville);

            if ($propre !== $ville) {
                DB::table('villas')->where('ville', $ville)->update(['ville' => $propre, 'updated_at' => now()]);
            }
        }
    }

    public function down(): void {}
};
