<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PeriodClosing
{
    public static function assertOpen(int $unitId, ?string ...$dates): void
    {
        $periods = array_values(array_unique(array_filter(array_map(
            static fn (?string $date): ?string => $date !== null && strlen($date) >= 7 ? substr($date, 0, 7) : null,
            $dates
        ))));

        if ($periods === []) {
            return;
        }

        DB::table('business_units')->where('id', $unitId)->lockForUpdate()->firstOrFail();

        $closed = DB::table('closed_periods')
            ->where('business_unit_id', $unitId)
            ->whereIn('period', $periods)
            ->sharedLock()
            ->first();

        if ($closed) {
            throw ValidationException::withMessages([
                'period' => "Periode pembukuan {$closed->period} untuk PT ini sudah ditutup dan dikunci.",
            ]);
        }
    }
}
