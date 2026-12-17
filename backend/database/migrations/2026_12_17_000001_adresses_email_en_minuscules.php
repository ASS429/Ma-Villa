<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Aligne les adresses déjà enregistrées sur la règle des minuscules
 * (`User::email()`). Au 17 décembre 2026 : un compte sur 35, aucun doublon.
 *
 * Une adresse qui tomberait sur celle d'un autre compte n'est pas touchée :
 * fusionner deux comptes est une décision, pas une migration. Elle est
 * signalée au journal.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (DB::table('users')->orderBy('id')->get(['id', 'email']) as $compte) {
            $adresse = mb_strtolower(trim($compte->email));

            if ($adresse === $compte->email) {
                continue;
            }

            if (DB::table('users')->where('email', $adresse)->exists()) {
                Log::warning('Adresse laissée telle quelle : un autre compte porte déjà sa forme en minuscules', ['user_id' => $compte->id]);

                continue;
            }

            DB::table('users')->where('id', $compte->id)->update(['email' => $adresse]);
        }
    }

    // La casse d'origine n'est pas gardée : rien à défaire, et rien ne dépend d'elle.
    public function down(): void {}
};
