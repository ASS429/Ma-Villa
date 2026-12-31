<?php

use App\Models\Commande;
use App\Models\Paiement;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Une ligne par facture ouverte chez PayDunya, jamais écrasée.
 *
 * Un paiement ne gardait que son dernier jeton : payer la première facture après en avoir
 * ouvert une seconde ne se rattachait plus à rien.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tentatives_de_paiement', function (Blueprint $table) {
            $table->id();
            $table->morphs('payable');
            $table->string('token_paydunya')->unique();
            $table->string('methode', 30)->nullable();
            // Qui paie : c'est à ce numéro qu'on rend un double règlement.
            $table->string('telephone_payeur', 30)->nullable();
            $table->unsignedInteger('montant');
            // en_attente, remplacee, reussi, echoue, ecart (montant reçu inattendu).
            $table->string('statut', 20)->default('en_attente');
            $table->boolean('en_double')->default(false);
            $table->json('liens')->nullable();
            $table->json('reponse_prestataire')->nullable();
            $table->timestamp('verifiee_le')->nullable();
            $table->timestamp('traitee_le')->nullable();
            $table->timestamps();
            $table->index(['statut', 'created_at']);
        });

        // Les factures déjà ouvertes, pour qu'une notification tardive les retrouve.
        $reprendre = fn (string $table, string $type, string $montant, string $statut, ?string $methode) => DB::table($table)
            ->whereNotNull('token_paydunya')
            ->orderBy('id')
            ->get()
            ->each(fn ($ligne) => DB::table('tentatives_de_paiement')->insertOrIgnore([
                'payable_type'     => $type,
                'payable_id'       => $ligne->id,
                'token_paydunya'   => $ligne->token_paydunya,
                'methode'          => $methode ? $ligne->{$methode} : null,
                'telephone_payeur' => $ligne->telephone_payeur ?? null,
                'montant'          => (int) round((float) $ligne->{$montant}),
                'statut'           => in_array($ligne->{$statut}, ['reussi', 'echoue'], true) ? $ligne->{$statut} : 'en_attente',
                'created_at'       => $ligne->created_at,
                'updated_at'       => $ligne->updated_at,
            ]));

        $reprendre('paiements', Paiement::class, 'montant', 'statut', 'methode');
        $reprendre('commandes', Commande::class, 'montant_total', 'statut_paiement', null);
    }

    public function down(): void
    {
        Schema::dropIfExists('tentatives_de_paiement');
    }
};
