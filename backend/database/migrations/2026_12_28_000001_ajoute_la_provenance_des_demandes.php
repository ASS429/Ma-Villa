<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * D'où vient un devis ou une demande particulière posé depuis le site : le nom
 * de campagne du lien d'arrivée (`utm_source / utm_campaign / utm_content`),
 * par exemple « facebook / jeunes / promo14 ». Vide pour une visite directe.
 *
 * Sans lui, la campagne de décembre 2026 ne disait pas quelle publicité amenait
 * des demandes : Meta compte des clics, pas ce que le visiteur fait ensuite, et
 * le site n'a — volontairement — aucun traceur publicitaire.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['devis', 'demandes_particulieres'] as $table) {
            Schema::table($table, function (Blueprint $t) {
                $t->string('provenance', 120)->nullable();
            });
        }
    }

    public function down(): void
    {
        foreach (['devis', 'demandes_particulieres'] as $table) {
            Schema::table($table, function (Blueprint $t) {
                $t->dropColumn('provenance');
            });
        }
    }
};
