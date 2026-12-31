<?php

namespace App\Console\Commands;

use App\Models\Photo;
use App\Services\MediaHeberge;
use App\Services\ReductionImage;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/**
 * Prépare les petites versions des photos (480 et 960 px de large, WebP).
 *
 * Une carte de 180 px au téléphone recevait la photo entière, jusqu'à 600 Ko,
 * sur un forfait payé au volume. Les petites versions sont rangées à côté de
 * l'originale, sous la même adresse suivie de `.480.webp` et `.960.webp` ; le
 * site ne les demande que si la colonne `tailles` le permet.
 *
 * Hors de l'envoi, qui n'attend pas ; une photo toute neuve est servie entière
 * quelques minutes.
 */
class PreparerLesTailles extends Command
{
    protected $signature = 'passetemps:preparer-les-tailles
                            {--duree-max=240 : s’arrêter après tant de secondes}';

    protected $description = 'Prépare les petites versions des photos qui n’en ont pas';

    public function handle(ReductionImage $reduction): int
    {
        $disque = Storage::disk(config('filesystems.media'));
        $fin = microtime(true) + max(1, (int) $this->option('duree-max'));
        $pretes = $impossibles = $echecs = 0;

        Photo::whereNull('tailles')->chunkById(50, function ($photos) use ($disque, $reduction, $fin, &$pretes, &$impossibles, &$echecs) {
            foreach ($photos as $photo) {
                if (microtime(true) > $fin) {
                    return false;
                }

                try {
                    $faites = $this->preparer($photo, $disque, $reduction);
                } catch (\Throwable $e) {
                    // Stockage injoignable : la photo reste à préparer, au prochain passage.
                    report($e);
                    $echecs++;

                    continue;
                }

                $faites ? $pretes++ : $impossibles++;
                // La même image sert souvent à l'annonce et à son logement.
                Photo::where('url', $photo->url)->update(['tailles' => $faites]);
            }
        });

        $this->info("{$pretes} photo(s) prête(s), {$impossibles} sans petite version possible, {$echecs} échec(s).");

        return $echecs > 0 ? self::FAILURE : self::SUCCESS;
    }

    private function preparer(Photo $photo, $disque, ReductionImage $reduction): bool
    {
        $chemin = MediaHeberge::chemin($photo->url);
        if ($chemin === null || ! preg_match('/\.(jpe?g|png|webp)$/i', $chemin) || ! $disque->exists($chemin)) {
            return false;
        }

        $temporaire = tempnam(sys_get_temp_dir(), 'photo');
        try {
            file_put_contents($temporaire, $disque->get($chemin));
            $versions = $reduction->petites($temporaire);
            foreach ($versions as $largeur => $octets) {
                $disque->put("{$chemin}.{$largeur}.webp", $octets, 'public');
            }

            return $versions !== [];
        } finally {
            @unlink($temporaire);
        }
    }
}
