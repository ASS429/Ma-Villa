<?php

namespace App\Jobs;

use App\Models\Temoin;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Passe par la file comme un vrai message : s'il n'arrive pas, eux non plus. */
class BattementDeLaFile implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    /** Un seul en attente : une file arrêtée n'en empile pas des centaines. */
    public int $uniqueFor = 3600;

    public function handle(): void
    {
        Temoin::noter('file');
    }
}
