<?php

namespace App\Console\Commands;

use App\Models\Temoin;
use App\Services\Sauvegarde;
use Illuminate\Console\Command;

class SauvegarderLaBase extends Command
{
    protected $signature = 'passetemps:sauvegarder-la-base';

    protected $description = 'Copie la base, la chiffre et la range hors de l’hébergeur';

    public function handle(): int
    {
        if (! Sauvegarde::reglee()) {
            $this->warn('Sauvegarde non réglée : voir config/sauvegarde.php.');

            return self::SUCCESS;
        }

        try {
            $copie = Sauvegarde::faire();
        } catch (\Throwable $e) {
            // Le témoin ne bouge pas : la console le dira.
            report($e);
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        Temoin::noter('sauvegarde', $copie);
        $this->info("{$copie['fichier']} : ".number_format($copie['octets'] / 1024, 0, ',', ' ').' Ko.');

        return self::SUCCESS;
    }
}
