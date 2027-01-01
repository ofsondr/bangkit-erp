<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class WarehouseStock
{
    // Writers hold the business-unit lock until the movement or hold is committed.
    public static function available(int $unit, string $site, string $warehouse, int $item, string $uom): string
    {
        $key = ['business_unit_id' => $unit, 'site' => $site, 'warehouse' => $warehouse, 'item_id' => $item, 'uom' => $uom];
        $balance = DB::table('stock_movements')->where($key)->sum('qty');
        $held = DB::table('stock_reservations')->where($key)->sum('qty');

        return bcsub((string) $balance, (string) $held, 2);
    }
}
