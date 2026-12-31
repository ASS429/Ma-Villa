<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\JournalAdmin;
use App\Notifications\ReinitialiserMotDePasse;
use App\Notifications\VerifierAdresseEmail;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

/** Les messages que la file a renoncé à envoyer. */
class MessagesNonPartisController extends Controller
{
    /** Un lien qui vit une heure : renvoyé plus tard, il serait mort. */
    private const PERIMES = [ReinitialiserMotDePasse::class, VerifierAdresseEmail::class];

    /** Au-delà d'une semaine, un message n'a plus de sens pour qui le reçoit. */
    public static function recents(): Builder
    {
        return DB::table('failed_jobs')->where('failed_at', '>=', now()->subWeek());
    }

    public function renvoyer(Request $request): JsonResponse
    {
        [$perimes, $aRenvoyer] = self::recents()->pluck('payload', 'uuid')
            ->partition(fn (string $p) => in_array(json_decode($p, true)['displayName'] ?? null, self::PERIMES, true));

        DB::table('failed_jobs')->whereIn('uuid', $perimes->keys())->delete();
        if ($aRenvoyer->isNotEmpty()) {
            Artisan::call('queue:retry', ['id' => $aRenvoyer->keys()->all()]);
        }

        $bilan = ['renvoyes' => $aRenvoyer->count(), 'perimes' => $perimes->count()];
        JournalAdmin::consigner($request->user(), 'messages.renvoyes', null, 'Messages non partis', $bilan, $request->ip());

        return response()->json($bilan);
    }
}
