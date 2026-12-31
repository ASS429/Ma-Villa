<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;

/** À lancer une fois, sur le poste de l'exploitant. La clé privée ne s'affiche jamais. */
class ClesDeSauvegarde extends Command
{
    protected $signature = 'passetemps:cles-de-sauvegarde {fichier : où écrire la clé privée, hors du dépôt}';

    protected $description = 'Crée la paire de clés des sauvegardes';

    public function handle(): int
    {
        $fichier = $this->argument('fichier');
        $dossier = realpath(dirname($fichier));
        $depot = realpath(base_path('..'));

        if ($dossier === false || file_exists($fichier)) {
            $this->error($dossier === false ? 'Ce dossier n’existe pas.' : 'Ce fichier existe déjà : l’écraser rendrait les copies passées illisibles.');

            return self::FAILURE;
        }
        // Le dépôt est public.
        if (str_starts_with($dossier.DIRECTORY_SEPARATOR, $depot.DIRECTORY_SEPARATOR)) {
            $this->error('Choisissez un dossier hors du projet : le dépôt est public.');

            return self::FAILURE;
        }

        $paire = sodium_crypto_box_keypair();
        if (file_put_contents($fichier, base64_encode($paire)) === false) {
            $this->error('La clé privée n’a pas pu être écrite.');

            return self::FAILURE;
        }

        $this->info("Clé privée écrite dans {$fichier}. Gardez-en une seconde copie ailleurs.");
        $this->line('SAUVEGARDE_CLE_PUBLIQUE='.base64_encode(sodium_crypto_box_publickey($paire)));

        return self::SUCCESS;
    }
}
