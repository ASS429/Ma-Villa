<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('logements', fn (Blueprint $t) => $t->boolean('jour_de_battement')->default(false));
    }

    public function down(): void
    {
        Schema::table('logements', fn (Blueprint $t) => $t->dropColumn('jour_de_battement'));
    }
};
