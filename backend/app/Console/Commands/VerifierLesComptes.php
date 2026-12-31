<?php

namespace App\Console\Commands;

use App\Models\Temoin;
use App\Models\User;
use App\Notifications\ComptesAVerifier;
use App\Services\ControleDesComptes;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Notification;

class VerifierLesComptes extends Command
{
    protected $signature = 'passetemps:verifier-les-comptes';

    protected $description = 'Relit toutes les écritures d’argent et signale ce qui ne tombe pas juste (lecture seule)';

    public function handle(): int
    {
        $connus = array_column(Temoin::find('comptes')?->detail ?? [], 'texte');
        $ecarts = ControleDesComptes::ecarts();
        Temoin::noter('comptes', $ecarts);

        if ($ecarts === []) {
            $this->info('Les comptes tombent juste.');

            return self::SUCCESS;
        }

        $textes = array_column($ecarts, 'texte');
        array_map($this->error(...), $textes);

        // Un courriel par écart nouveau, pas un par nuit : la console garde la ligne.
        if (array_diff($textes, $connus) !== []) {
            Notification::send(User::where('role', 'admin')->get(), new ComptesAVerifier($textes));
        }

        return self::FAILURE;
    }
}
