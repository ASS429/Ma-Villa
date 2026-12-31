<?php

use App\Models\Villa;
use App\Services\Relecture;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('villas', fn (Blueprint $t) => $t->timestamp('modifiee_apres_validation_le')->nullable());

        // Celles qui portent déjà un numéro ou un lien se relisent une première fois.
        $aRelire = Villa::where('statut', 'validee')->with('logements:id,villa_id,nom,description')->get()
            ->filter(fn (Villa $v) => Relecture::aDesCoordonnees($v))->modelKeys();
        DB::table('villas')->whereIn('id', $aRelire)->update(['modifiee_apres_validation_le' => now()]);
    }

    public function down(): void
    {
        Schema::table('villas', fn (Blueprint $t) => $t->dropColumn('modifiee_apres_validation_le'));
    }
};
