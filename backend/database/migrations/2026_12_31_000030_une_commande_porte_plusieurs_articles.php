<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Le panier : une commande porte une ou plusieurs lignes.
 *
 * `commandes.oeuvre_titre` et ses voisines restent, comme résumé : l'application
 * mobile déjà distribuée les lit. Le détail — ce qu'on prépare, ce qu'on rend au
 * stock — ne se lit que dans les lignes, y compris pour les commandes passées.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('commande_lignes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('commande_id')->constrained()->cascadeOnDelete();
            // Comme sur la commande : un article vendu ne se supprime pas.
            $table->foreignId('oeuvre_id')->constrained()->restrictOnDelete();
            $table->string('titre');
            $table->string('artiste');
            $table->string('taille', 40)->nullable();
            $table->unsignedSmallInteger('quantite');
            // Le prix de tous les exemplaires de la ligne, figé.
            $table->unsignedInteger('montant');
        });

        DB::table('commande_lignes')->insertUsing(
            ['commande_id', 'oeuvre_id', 'titre', 'artiste', 'taille', 'quantite', 'montant'],
            DB::table('commandes')->select('id', 'oeuvre_id', 'oeuvre_titre', 'oeuvre_artiste', 'taille', 'quantite', 'montant_oeuvre'),
        );
    }

    public function down(): void
    {
        Schema::dropIfExists('commande_lignes');
    }
};
