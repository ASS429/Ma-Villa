<?php

namespace App\Console\Commands;

use App\Models\TentativeDePaiement;
use App\Services\ReglementEnLigne;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

/**
 * Relit chez PayDunya les factures encore ouvertes.
 *
 * Un règlement se découvre par la notification du prestataire ou par l'écran d'attente du
 * client. L'une se perd, l'autre se ferme : sans cette passe, l'argent arrive et personne ne
 * le sait.
 *
 *     php artisan passetemps:rapprocher-les-paiements
 */
class RapprocherLesPaiements extends Command
{
    protected $signature = 'passetemps:rapprocher-les-paiements';

    protected $description = 'Relit chez PayDunya les paiements en attente et applique leur issue';

    private const PAR_PASSE = 50;

    public function handle(ReglementEnLigne $reglement): int
    {
        // Toutes les cinq minutes pendant la première heure, puis une fois par heure.
        $tentatives = TentativeDePaiement::query()->vivante()
            ->where(fn ($q) => $q
                ->whereNull('verifiee_le')
                ->orWhere('verifiee_le', '<=', now()->subHour())
                ->orWhere(fn ($r) => $r
                    ->where('created_at', '>=', now()->subHour())
                    ->where('verifiee_le', '<=', now()->subMinutes(4))))
            ->latest('id')
            ->limit(self::PAR_PASSE)
            ->get();

        $relues = $reglees = $muettes = 0;

        foreach ($tentatives as $tentative) {
            $muettes = $reglement->regler($tentative) === null ? $muettes + 1 : 0;
            $relues++;
            $reglees += (int) ($tentative->statut === 'reussi');

            // Trois silences de suite : PayDunya est en panne, inutile d'insister cinquante fois.
            if ($muettes === 3) {
                break;
            }
        }

        if ($relues > 0) {
            Log::info("Rapprochement des paiements : {$relues} relue(s), {$reglees} réglée(s).");
        }
        $this->info("{$relues} tentative(s) relue(s), {$reglees} réglée(s).");

        return self::SUCCESS;
    }
}
