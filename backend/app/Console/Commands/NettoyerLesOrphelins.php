<?php

namespace App\Console\Commands;

use App\Models\Photo;
use App\Models\User;
use App\Services\MediaHeberge;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/**
 * Les photos envoyées que plus aucune annonce ne montre.
 *
 * Un formulaire abandonné laisse ses photos dans le stockage ; une annonce
 * supprimée avant décembre 2026 aussi, et la photo reste lisible par qui en a
 * gardé l'adresse. Sans `--appliquer`, la commande compte et ne touche à rien.
 */
class NettoyerLesOrphelins extends Command
{
    protected $signature = 'passetemps:nettoyer-les-orphelins
                            {--appliquer : supprimer vraiment (sinon, simulation)}';

    protected $description = 'Liste ou supprime les photos du stockage que rien ne montre plus';

    public function handle(): int
    {
        $appliquer = (bool) $this->option('appliquer');
        $disque = Storage::disk(config('filesystems.media'));

        // Une ligne de photo dont l'annonce n'existe plus ne montre rien.
        $lignesMortes = Photo::whereDoesntHaveMorph('photoable', '*');
        $montrees = Photo::whereHasMorph('photoable', '*')->pluck('url')
            ->merge(User::whereNotNull('avatar')->pluck('avatar'))
            ->map(fn (string $url) => MediaHeberge::chemin($url))
            ->filter()->flip();

        // Quarante-huit heures : le temps d'un formulaire laissé ouvert.
        $limite = now()->subHours(48)->getTimestamp();
        $orphelins = collect($disque->allFiles('uploads'))
            // Une petite version (`….480.webp`) suit le sort de sa photo.
            ->reject(fn (string $chemin) => $montrees->has(preg_replace('/\.(480|960)\.webp$/', '', $chemin)))
            ->filter(fn (string $chemin) => $disque->lastModified($chemin) < $limite)
            ->values();

        $poids = $orphelins->sum(fn (string $chemin) => $disque->size($chemin));
        $orphelins->groupBy(fn (string $chemin) => dirname($chemin))
            ->each(fn ($fichiers, string $dossier) => $this->line("  {$dossier} : {$fichiers->count()}"));

        $lignes = (clone $lignesMortes)->count();

        if ($appliquer) {
            // L'original gardé par `alleger-photos` part avec la photo.
            $orphelins->each(fn (string $chemin) => $disque->delete([$chemin, "originaux/{$chemin}"]));
            $lignesMortes->delete();
        }

        $this->info(sprintf(
            '%d fichier(s), %.1f Mo, et %d ligne(s) sans annonce %s.',
            $orphelins->count(), $poids / 1048576, $lignes,
            $appliquer ? 'supprimés' : 'à supprimer (simulation, ajoutez --appliquer)',
        ));

        return self::SUCCESS;
    }
}
