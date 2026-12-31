<?php

namespace App\Console\Commands;

use App\Services\Sauvegarde;
use Illuminate\Console\Command;

/** Rend un fichier que `pg_restore` sait lire. À lancer sur le poste qui a la clé privée. */
class OuvrirUneSauvegarde extends Command
{
    protected $signature = 'passetemps:ouvrir-une-sauvegarde
                            {copie : le fichier .dump.scelle}
                            {cle : le fichier de la clé privée}';

    protected $description = 'Déchiffre une copie de la base';

    public function handle(): int
    {
        $sortie = preg_replace('/\.scelle$/', '', $this->argument('copie'), count: $change);
        if ($change === 0 || ! is_file($this->argument('copie')) || ! is_file($this->argument('cle'))) {
            $this->error('Donnez une copie .dump.scelle et le fichier de la clé privée.');

            return self::FAILURE;
        }

        try {
            file_put_contents($sortie, Sauvegarde::ouvrir(
                file_get_contents($this->argument('copie')), file_get_contents($this->argument('cle'))));
        } catch (\Throwable $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->info("Copie ouverte : {$sortie}. Elle contient des données personnelles, en clair.");

        return self::SUCCESS;
    }
}
