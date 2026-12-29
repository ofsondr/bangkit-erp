<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class IndonesianVat
{
    public const CODES = ['STANDARD', 'LUXURY', 'EXEMPT', 'OUTSIDE_SCOPE'];

    public static function invoiceFields(array $lines): array
    {
        $tax = $base = '0.00';
        foreach ($lines as $line) {
            $base = bcadd($base, (string) $line['dpp'], 2);
            $tax = bcadd($tax, (string) $line['tax_amount'], 2);
        }

        return ['dpp' => $base, 'tax_amount' => $tax, 'tax_lines' => json_encode($lines, JSON_THROW_ON_ERROR)];
    }

    public static function line(array $line): array
    {
        $item = DB::table('items')->find($line['item_id'], ['category', 'tax_code']);
        $default = $item->tax_code ?? (in_array($item->category, ['FEED', 'DOC', 'LIVE_BIRD'], true) ? 'EXEMPT' : 'STANDARD');
        $code = $line['tax_code'] ?? $default;
        if (! in_array($code, self::CODES, true) || ($code !== $default && trim($line['tax_reason'] ?? '') === '')) {
            throw ValidationException::withMessages(['items' => 'A valid tax code and a reason for changing the item default are required.']);
        }

        return self::amounts($line, $code);
    }

    public static function amounts(array $line, string $code): array
    {
        $net = (string) $line['subtotal'];
        $dpp = $code === 'STANDARD' ? bcdiv(bcadd(bcmul($net, '11', 2), '0.06', 2), '12', 2) : $net;
        $tax = match ($code) {
            'STANDARD' => bcmul($net, '0.11', 4),
            'LUXURY' => bcmul($net, '0.12', 4),
            default => '0',
        };

        return [...$line, 'tax_code' => $code, 'dpp' => $code === 'OUTSIDE_SCOPE' ? '0.00' : $dpp, 'tax_amount' => bcadd($tax, '0.005', 2)];
    }
}
