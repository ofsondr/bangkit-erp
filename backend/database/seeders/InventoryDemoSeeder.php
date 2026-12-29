<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class InventoryDemoSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('Local demo only.');
        }
        $this->call([DemoTransactionsSeeder::class, OrderToCashDemoSeeder::class]);
        $reference = 'fe300001-0000-4000-8000-000000000001';
        if (DB::table('stock_transfers')->where('reference', $reference)->exists()) {
            return;
        }
        $stock = DB::table('stock_movements')->where('site', 'MAIN')->groupBy('business_unit_id', 'item_id', 'uom')
            ->havingRaw('SUM(qty) >= 1')->orderBy('business_unit_id')->orderBy('item_id')->orderBy('uom')->first(['business_unit_id', 'item_id', 'uom']);
        if (! $stock) {
            throw new RuntimeException('Seed a received purchase order first.');
        }
        DB::table('stock_transfers')->insert([...(array) $stock, 'destination_unit_id' => $stock->business_unit_id, 'from_site' => 'MAIN', 'from_warehouse' => 'MAIN',
            'to_site' => 'DEMO', 'to_warehouse' => 'WH01', 'qty' => 1, 'reference' => $reference, 'date' => today()->toDateString(),
            'created_by' => DB::table('users')->where('role', 'SUPERADMIN')->firstOrFail()->id]);
    }
}
