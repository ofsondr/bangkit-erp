<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DocumentNumbering
{
    public function next(object $unit, string $type, string $date): string
    {
        return DB::transaction(function () use ($unit, $type, $date): string {
            $date = CarbonImmutable::parse($date);
            $period = match ($unit->seq_reset_period) {
                'MONTHLY' => $date->format('Y-m'),
                'YEARLY' => $date->format('Y'),
                default => throw ValidationException::withMessages(['numbering' => 'The business unit has an invalid document numbering period.']),
            };
            $key = ['business_unit_id' => $unit->id, 'doc_type' => $type, 'period' => $period];
            $now = now();

            DB::table('document_sequences')->upsert([
                [...$key, 'last_number' => 0, 'created_at' => $now, 'updated_at' => $now],
            ], array_keys($key), ['doc_type']);

            $sequence = DB::table('document_sequences')->where($key)->lockForUpdate()->first();
            $next = $sequence->last_number + 1;
            $romanMonths = explode(' ', 'I II III IV V VI VII VIII IX X XI XII');
            $format = $type === 'PO' ? $unit->po_number_format : '{doc_type}/{unit}/{year}/{month}/{seq}';
            $number = strtr($format, [
                '{seq}' => str_pad((string) $next, 4, '0', STR_PAD_LEFT),
                '{doc_type}' => $type,
                '{unit}' => $unit->code,
                '{year}' => $date->format('Y'),
                '{month}' => $date->format('m'),
                '{roman_month}' => $romanMonths[$date->month - 1],
            ]);

            if (! str_contains($format, '{seq}') || strlen($number) > 60 || str_contains($number, '{')) {
                throw ValidationException::withMessages(['numbering' => 'The business unit has an invalid document number format.']);
            }

            DB::table('document_sequences')->where('id', $sequence->id)->update([
                'last_number' => $next,
                'updated_at' => $now,
            ]);

            return $number;
        });
    }
}
