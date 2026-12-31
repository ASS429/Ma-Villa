<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Une réservation payée ne s'efface plus en cascade.
 *
 * Les clés d'origine (avril 2025) emportaient `paiements` avec la réservation,
 * et la réservation avec le tarif, le logement ou le client. Elles deviennent
 * restrictives : la base refuse, et `App\Services\Suppression` range avant de
 * supprimer. `restrict` ne demande aucune donnée nouvelle ; les clés existant
 * déjà, aucune ligne orpheline ne peut faire échouer la pose.
 */
return new class extends Migration
{
    private const CLES = [
        ['paiements', 'reservation_id', 'reservations'],
        ['reservations', 'tarif_id', 'tarifs'],
        ['reservations', 'logement_id', 'logements'],
        ['reservations', 'user_id', 'users'],
    ];

    public function up(): void
    {
        foreach (self::CLES as [$table, $colonne, $cible]) {
            $this->remplacer($table, $colonne, $cible, 'restrict');
        }
    }

    public function down(): void
    {
        foreach (self::CLES as [$table, $colonne, $cible]) {
            $this->remplacer($table, $colonne, $cible, 'cascade');
        }
    }

    private function remplacer(string $table, string $colonne, string $cible, string $regle): void
    {
        Schema::table($table, function (Blueprint $t) use ($colonne) {
            $t->dropForeign([$colonne]);
        });
        Schema::table($table, function (Blueprint $t) use ($colonne, $cible, $regle) {
            $t->foreign($colonne)->references('id')->on($cible)->onDelete($regle);
        });
    }
};
