<?php

namespace App\Services;

use Monolog\Formatter\JsonFormatter;
use Monolog\LogRecord;

/** Une ligne de journal telle que Railway la lit : `level` en toutes lettres, le reste à plat. */
final class JournalRailway extends JsonFormatter
{
    public function format(LogRecord $record): string
    {
        return $this->toJson([
            'level' => strtolower($record->level->getName()),
            'message' => $record->message,
            'time' => $record->datetime->format('Y-m-d\TH:i:s.vP'),
            ...(array) $this->normalize([...$record->context, ...$record->extra]),
        ], true)."\n";
    }
}
