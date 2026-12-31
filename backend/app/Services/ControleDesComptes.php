<?php

namespace App\Services;

use App\Models\DemandeService;
use App\Models\Paiement;
use App\Models\Reglement;
use App\Models\Remboursement;
use App\Models\Reversement;
use App\Models\TentativeDePaiement;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Les comptes tombent-ils juste ? Lecture seule.
 *
 * Les règles d'argent sont tenues par des tests, mais sur des données inventées. Ici, les mêmes
 * règles sont relues chaque nuit sur les vraies : une écriture incohérente se voit le lendemain,
 * pas le jour où un propriétaire la réclame.
 */
final class ControleDesComptes
{
    /** Les parts sont arrondies au franc. */
    private const TOLERANCE = 1;

    /** @return list<array{texte: string, lien: string}> Vide quand tout tombe juste. */
    public static function ecarts(): array
    {
        return [
            ...self::parts(),
            ...self::sejoursPayes(),
            ...self::recus(),
            ...self::versements(),
            ...self::partisDeuxFois(),
            ...self::remboursements(),
            ...self::suiteDesRecus(),
            ...self::chevauchements(),
            ...self::doublesNonSignales(),
            ...self::fonds(),
        ];
    }

    private static function ecart(string $texte, string $lien = '/admin/reservations'): array
    {
        return ['texte' => $texte, 'lien' => $lien];
    }

    /** Commission et part du propriétaire, telles que fixées au paiement, font le montant. */
    private static function parts(): array
    {
        return Paiement::query()->abouti()
            ->whereRaw('ABS(montant - commission - COALESCE(part_avant_remboursement, montant_proprietaire)) > ?', [self::TOLERANCE])
            ->pluck('reservation_id')
            ->map(fn ($id) => self::ecart("Réservation n° {$id} : la commission et la part du propriétaire ne font pas le montant payé."))
            ->all();
    }

    private static function sejoursPayes(): array
    {
        $payes = fn (string $statut) => Paiement::query()->abouti()
            ->whereHas('reservation', fn (Builder $r) => $r->where('statut', $statut)->whereNull('annulation_demandee_le')->whereDoesntHave('remboursements'))
            ->pluck('reservation_id');

        return [
            ...$payes('en_attente')->map(fn ($id) => self::ecart("Réservation n° {$id} : payé, mais le séjour n’est pas confirmé.")),
            ...$payes('annulee')->map(fn ($id) => self::ecart("Réservation n° {$id} : payé puis annulé, sans décision de remboursement.")),
        ];
    }

    /** L'argent reçu à la main : ce que disent les reçus est ce que dit le dossier. */
    private static function recus(): array
    {
        $somme = fn (string $dossier) => Reglement::query()->valide()->whereNotNull($dossier)
            ->groupBy($dossier)->selectRaw("{$dossier}, SUM(montant) as total")->pluck('total', $dossier);
        $differents = fn ($recus, $attendus) => $recus->keys()->merge($attendus->keys())->unique()
            ->filter(fn ($id) => abs((float) ($recus[$id] ?? 0) - (float) ($attendus[$id] ?? 0)) > self::TOLERANCE);

        $sejours = Paiement::query()->abouti()->where('hors_ligne', true)->pluck('montant', 'reservation_id');
        $trajets = DemandeService::query()->whereNotNull('encaisse_le')->pluck('montant_encaisse', 'id');

        return [
            ...$differents($somme('reservation_id'), $sejours)
                ->map(fn ($id) => self::ecart("Réservation n° {$id} : les reçus et le paiement ne concordent pas.", '/admin/reglements')),
            ...$differents($somme('demande_service_id'), $trajets)
                ->map(fn ($id) => self::ecart("Demande de service n° {$id} : le montant reçu n’a pas le reçu correspondant.", '/admin/demandes')),
        ];
    }

    private static function versements(): array
    {
        return Reversement::query()->whereIn('statut', ['manuel', 'reussi', 'en_cours'])
            ->withSum('paiements as du', 'montant_proprietaire')->get()
            ->filter(fn (Reversement $r) => abs((float) $r->montant - (float) $r->du) > self::TOLERANCE)
            ->map(fn (Reversement $r) => self::ecart("Versement n° {$r->id} à {$r->beneficiaire_nom} : son montant ne correspond pas aux séjours qu’il règle.", '/admin/reversements'))
            ->values()->all();
    }

    private static function partisDeuxFois(): array
    {
        return [
            ...Paiement::query()->whereNotNull('reversement_id')->whereNotNull('transmis_le')->pluck('reservation_id')
                ->map(fn ($id) => self::ecart("Réservation n° {$id} : versé au propriétaire et transmis aux associés.", '/admin/reversements')),
            // Un versement échoué rend ses paiements à la file : sinon plus rien ne les réclame.
            ...Paiement::query()->whereHas('reversement', fn (Builder $r) => $r->where('statut', 'echoue'))->pluck('reservation_id')
                ->map(fn ($id) => self::ecart("Réservation n° {$id} : la part est rattachée à un versement échoué, donc plus personne ne la réclame.", '/admin/reversements')),
        ];
    }

    private static function remboursements(): array
    {
        $rendus = Remboursement::query()->groupBy('paiement_id')->selectRaw('paiement_id, SUM(montant) as total')->pluck('total', 'paiement_id');
        $lien = '/admin/remboursements';

        return [
            ...Paiement::query()->where(fn (Builder $q) => $q->whereIn('id', $rendus->keys())->orWhere('rendu_au_client', '>', 0))->get()
                ->filter(fn (Paiement $p) => max((float) ($rendus[$p->id] ?? 0), (float) $p->rendu_au_client) > (float) $p->montant + self::TOLERANCE)
                ->map(fn (Paiement $p) => self::ecart("Réservation n° {$p->reservation_id} : on a rendu plus que reçu.", $lien)),
            ...Paiement::query()->whereNotNull('part_avant_remboursement')->whereNotIn('id', $rendus->keys())->pluck('reservation_id')
                ->map(fn ($id) => self::ecart("Réservation n° {$id} : la part du propriétaire a été réduite sans remboursement enregistré.", $lien)),
        ];
    }

    /** Un reçu ne s'efface pas, il s'annule : un numéro qui manque est un reçu disparu. */
    private static function suiteDesRecus(): array
    {
        return Reglement::query()->groupBy('annee')->selectRaw('annee, COUNT(*) as nombre, MAX(rang) as dernier')->toBase()->get()
            ->filter(fn ($a) => (int) $a->dernier !== (int) $a->nombre)
            ->map(function ($a) {
                $trous = abs($a->dernier - $a->nombre);

                return self::ecart("Il manque {$trous} reçu".($trous > 1 ? 's' : '')." dans la suite de {$a->annee}.", '/admin/reglements');
            })->values()->all();
    }

    /** Un séjour passé ne se corrige plus : seuls ceux en cours ou à venir comptent. */
    private static function chevauchements(): array
    {
        return DB::table('reservations as a')
            ->join('reservations as b', fn ($j) => $j
                ->on('a.logement_id', '=', 'b.logement_id')->on('a.id', '<', 'b.id')
                ->on('a.date_debut', '<=', 'b.date_fin')->on('a.date_fin', '>=', 'b.date_debut'))
            ->leftJoin('tarifs as ta', 'ta.id', '=', 'a.tarif_id')
            ->leftJoin('tarifs as tb', 'tb.id', '=', 'b.tarif_id')
            // Deux nuitées qui se touchent au jour du départ ne se marchent pas dessus.
            ->where(fn ($q) => $q
                ->where(fn ($q) => $q->whereColumn('a.date_debut', '<', 'b.date_fin')->whereColumn('a.date_fin', '>', 'b.date_debut'))
                ->orWhereRaw("coalesce(ta.type_tarif, '') <> 'nuitee'")
                ->orWhereRaw("coalesce(tb.type_tarif, '') <> 'nuitee'"))
            ->where('a.statut', '!=', 'annulee')->where('b.statut', '!=', 'annulee')
            ->whereDate('a.date_fin', '>=', now()->toDateString())
            ->whereDate('b.date_fin', '>=', now()->toDateString())
            ->get(['a.id as une', 'b.id as autre'])
            ->map(fn ($c) => self::ecart("Les réservations n° {$c->une} et n° {$c->autre} occupent le même logement aux mêmes dates."))
            ->all();
    }

    private static function doublesNonSignales(): array
    {
        return TentativeDePaiement::query()->where('statut', 'reussi')->where('en_double', false)
            ->groupBy('payable_type', 'payable_id')->havingRaw('COUNT(*) > 1')
            ->selectRaw('payable_type, payable_id')->toBase()->get()
            ->map(fn ($t) => self::ecart(
                (is_a($t->payable_type, Paiement::class, true) ? 'Paiement' : 'Commande')." n° {$t->payable_id} : payé deux fois sans être signalé.",
                is_a($t->payable_type, Paiement::class, true) ? '/admin/reservations' : '/admin/commandes',
            ))->all();
    }

    /** Ce qu'on doit aux autres tient dans ce qu'on a reçu et pas encore fait repartir. */
    private static function fonds(): array
    {
        $ecarts = [];
        foreach ([false => 'sur PayDunya', true => 'à la main'] as $horsLigne => $ou) {
            $tenu = (float) Paiement::query()->abouti()->where('hors_ligne', (bool) $horsLigne)
                ->whereNull('reversement_id')->whereNull('transmis_le')->sum(DB::raw('montant - rendu_au_client'))
                + ($horsLigne ? (float) DemandeService::query()->aReverser()->sum('montant_encaisse') : 0);

            if (Fonds::aGarder((bool) $horsLigne)['total'] > $tenu + self::TOLERANCE) {
                $ecarts[] = self::ecart("Ce qui est dû sur l’argent reçu {$ou} dépasse ce qui a été encaissé.", '/admin/reversements');
            }
        }

        return $ecarts;
    }
}
