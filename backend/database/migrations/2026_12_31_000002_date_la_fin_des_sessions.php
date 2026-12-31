<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Les sessions déjà ouvertes reçoivent la même durée que les nouvelles, à
 * compter d'aujourd'hui : personne n'est déconnecté par la mise en ligne.
 */
return new class extends Migration
{
    public function up(): void
    {
        $admins = DB::table('users')->where('role', 'admin')->pluck('id');
        $sansFin = fn () => DB::table('personal_access_tokens')->whereNull('expires_at');

        $sansFin()->whereIn('tokenable_id', $admins)->update(['expires_at' => now()->addDays(7)]);
        $sansFin()->update(['expires_at' => now()->addDays(60)]);
    }

    public function down(): void {}
};
