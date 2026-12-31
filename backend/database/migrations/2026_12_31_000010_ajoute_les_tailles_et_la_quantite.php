<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Les tailles d'un article, et le nombre d'exemplaires d'une commande.
 *
 * Un T-shirt du S au 4XL n'offrait aucun choix : l'acheteur devait écrire sa
 * taille dans la note. Les tailles vivent sur l'article — `[{nom, stock}]` —
 * et non dans une table : elles n'ont ni prix ni photo propres. Vides, l'article
 * garde son seul `stock`, comme avant.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('oeuvres', function (Blueprint $table) {
            $table->json('tailles')->nullable()->after('stock');
        });

        Schema::table('commandes', function (Blueprint $table) {
            $table->string('taille', 40)->nullable()->after('oeuvre_artiste');
            // `montant_oeuvre` porte le prix de tous les exemplaires de la commande.
            $table->unsignedSmallInteger('quantite')->default(1)->after('taille');
        });
    }

    public function down(): void
    {
        Schema::table('commandes', fn (Blueprint $table) => $table->dropColumn(['taille', 'quantite']));
        Schema::table('oeuvres', fn (Blueprint $table) => $table->dropColumn('tailles'));
    }
};
