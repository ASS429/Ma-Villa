<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('photos', function (Blueprint $table) {
            // null : à préparer ; true : `<adresse>.480.webp` et `.960.webp` existent ;
            // false : ce fichier ne se réduit pas (vidéo, image illisible, hébergée ailleurs).
            $table->boolean('tailles')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('photos', fn (Blueprint $table) => $table->dropColumn('tailles'));
    }
};
