<?php

namespace App\Services;

use App\Models\Logement;
use App\Models\Photo;
use App\Models\Reservation;
use App\Models\User;
use App\Models\Villa;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Effacer une annonce, un logement ou un compte sans jamais emporter d'argent.
 *
 * Une réservation payée est une écriture : elle se garde dix ans, et c'est
 * d'elle que dépendent la part due au propriétaire, les remboursements et les
 * chiffres du pilotage. Les clés de la base refusent désormais de l'effacer en
 * cascade ; ce service dit pourquoi à la personne qui clique, et range ce qui
 * peut partir (demandes jamais réglées, photos) avant de supprimer le reste.
 */
final class Suppression
{
    public const ARGENT = 'argent';
    public const SEJOUR_A_VENIR = 'a_venir';

    /**
     * Ce qui empêche d'effacer ces réservations, ou `null`.
     *
     * @param  Builder<Reservation>  $reservations
     */
    public static function obstacle(Builder $reservations): ?string
    {
        $payee = (clone $reservations)->where(fn (Builder $q) => $q
            ->whereHas('paiement', fn (Builder $p) => $p->where('statut', 'reussi'))
            ->orWhereHas('remboursements')
            ->orWhereHas('reglements'));

        if ($payee->exists()) {
            return self::ARGENT;
        }

        // Une demande en cours ou un séjour confirmé : quelqu'un compte dessus.
        $attendue = (clone $reservations)->bloquante()->whereDate('date_fin', '>=', now()->toDateString());

        return $attendue->exists() ? self::SEJOUR_A_VENIR : null;
    }

    /** @return Builder<Reservation> Les réservations reçues par une annonce. */
    public static function deLAnnonce(Villa $villa): Builder
    {
        return Reservation::whereHas('logement', fn (Builder $q) => $q->where('villa_id', $villa->id));
    }

    /** @return Builder<Reservation> Celles d'un compte : faites par lui, ou reçues sur ses annonces. */
    public static function duCompte(User $user): Builder
    {
        return Reservation::where(fn (Builder $q) => $q
            ->where('user_id', $user->id)
            ->orWhereHas('logement.villa', fn (Builder $v) => $v->where('user_id', $user->id)));
    }

    public static function logement(Logement $logement): void
    {
        DB::transaction(function () use ($logement) {
            self::effacer(Reservation::where('logement_id', $logement->id));
            $logement->photos()->delete();
            $logement->delete();
        });
    }

    public static function annonce(Villa $villa): void
    {
        DB::transaction(function () use ($villa) {
            self::effacer(self::deLAnnonce($villa));
            // Les photos sont polymorphes : aucune clé étrangère ne les emporte.
            Photo::where('photoable_type', (new Logement)->getMorphClass())
                ->whereIn('photoable_id', $villa->logements()->select('id'))->delete();
            $villa->photos()->delete();
            $villa->delete();
        });
    }

    public static function compte(User $user): void
    {
        DB::transaction(function () use ($user) {
            self::effacer(self::duCompte($user));
            $user->villas()->get()->each(fn (Villa $v) => self::annonce($v));
            $user->tokens()->delete();
            $user->delete();
        });
    }

    /**
     * Les demandes jamais réglées. Les clés de `paiements` et de
     * `reservations` refusent la cascade : on efface dans l'ordre, et une
     * réservation payée qui serait arrivée entre-temps fait échouer le tout.
     *
     * @param  Builder<Reservation>  $reservations
     */
    private static function effacer(Builder $reservations): void
    {
        $ids = $reservations->pluck('id');

        DB::table('paiements')->whereIn('reservation_id', $ids)->where('statut', '!=', 'reussi')->delete();
        Reservation::whereKey($ids)->delete();
    }
}
