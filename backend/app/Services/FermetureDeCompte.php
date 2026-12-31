<?php

namespace App\Services;

use App\Models\AbonnementPush;
use App\Models\Paiement;
use App\Models\Reservation;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Fermer un compte qu'on ne peut pas effacer.
 *
 * Un compte lié à de l'argent garde ses écritures — paiements, reçus,
 * versements — mais plus personne n'y entre : adresse sans boîte, mot de passe
 * que personne ne connaît, sessions et notifications coupées, annonces
 * retirées de la vente. Le nom reste, parce qu'un reçu doit pouvoir être relu.
 */
final class FermetureDeCompte
{
    /** Ce qui reste dû à ce propriétaire : il ne se ferme pas avant d'être payé. */
    public static function resteDu(User $user): int
    {
        $base = fn () => Paiement::query()->pourProprietaire($user->id);

        return (int) round(
            (float) $base()->exigible()->sum('montant_proprietaire')
            + (float) $base()->aVenir()->sum('montant_proprietaire')
            + (float) $base()->retenuFauteDeSolde()->sum('montant_proprietaire')
            + (float) $base()->enDecision()->sum('montant_proprietaire')
        );
    }

    public static function sejoursAVenir(User $user): bool
    {
        return Suppression::duCompte($user)->bloquante()
            ->whereDate('date_fin', '>=', now()->toDateString())->exists();
    }

    public static function fermer(User $user): void
    {
        DB::transaction(function () use ($user) {
            $ancienne = $user->email;

            $user->forceFill([
                'email'             => self::adresse($user),
                'phone'             => null,
                'password'          => Str::random(64),
                'remember_token'    => null,
                'email_verified_at' => null,
            ])->save();

            $user->villas()->where('statut', '!=', 'brouillon')->update(['statut' => 'rejetee', 'vedette' => false]);
            $user->tokens()->delete();
            AbonnementPush::where('user_id', $user->id)->delete();
            DB::table('password_reset_tokens')->where('email', $ancienne)->delete();
        });
    }

    public static function adresse(User $user): string
    {
        return "compte-ferme-{$user->id}@passetemps.sn";
    }

    public static function estFerme(User $user): bool
    {
        return $user->email === self::adresse($user);
    }
}
