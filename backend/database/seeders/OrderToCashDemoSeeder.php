<?php

namespace Database\Seeders;

use App\Services\Sales;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class OrderToCashDemoSeeder extends Seeder
{
    public function run(Sales $sales): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('Local demo only.');
        }
        DB::transaction(function () use ($sales) {
            $unit = DB::table('business_units')->where('code', 'BMU')->lockForUpdate()->firstOrFail();
            $name = 'Demo O2C - Restoran Nusantara';
            if (DB::table('customers')->where('business_unit_id', $unit->id)->where('name', $name)->exists()) {
                return;
            }
            $actor = DB::table('users')->where('business_unit_id', $unit->id)->where('role', 'ADMIN_UNIT')->firstOrFail()->id;
            $item = DB::table('items')->where('sku', 'SBB')->firstOrFail();
            $date = today()->subDays(15)->toDateString();
            $customer = $sales->post($unit, $actor, 'customer', [
                'code' => 'CUST-NUSANTARA',
                'name' => $name,
                'npwp' => '04.512.880.1-012.000',
                'is_pkp' => true,
                'default_tax_code' => 'STANDARD',
                'phone' => '021-7209415',
                'address' => 'Jl. Panglima Polim Raya No. 48, Jakarta Selatan',
            ]);
            $order = $sales->post($unit, $actor, 'order', ['date' => $date, 'customer_id' => $customer->id, 'items' => [['item_id' => $item->id, 'qty' => 5, 'unit_price' => 35000, 'uom' => 'Kg']]]);
            $shipment = $sales->post($unit, $actor, 'ship', ['date' => $date], $order->id);
            $invoice = $sales->post($unit, $actor, 'invoice', ['date' => $date, 'due_date' => today()->subDays(1)->toDateString()], $shipment->id);
            $sales->post($unit, $actor, 'receipt', ['date' => today()->toDateString(), 'amount' => 50000], $invoice->id);
        });
    }
}
