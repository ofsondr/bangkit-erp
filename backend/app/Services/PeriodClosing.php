<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PeriodClosing
{
    public static function assertOpen(int $unit, string ...$dates): void
    {
        DB::table('business_units')->where('id', $unit)->lockForUpdate()->firstOrFail();
        $periods = array_map(fn (string $date) => substr($date, 0, 7), $dates);
        if (DB::table('closed_periods')->where('business_unit_id', $unit)->whereIn('period', $periods)->sharedLock()->first()) {
            throw ValidationException::withMessages(['period' => 'Periode pembukuan PT sudah ditutup.']);
        }
    }
}
