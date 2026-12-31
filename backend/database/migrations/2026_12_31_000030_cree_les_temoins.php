<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Le dernier signe de vie de ce qui tourne sans témoin : ordonnanceur, file
 * d'envoi, sauvegarde, contrôle des comptes. En base et non dans le cache, que
 * chaque démarrage vide.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('temoins', function (Blueprint $table) {
            $table->string('cle', 40)->primary();
            $table->timestamp('le');
            $table->json('detail')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('temoins');
    }
};
