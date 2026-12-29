<?php

namespace Database\Seeders;

use App\Services\CustomerPurchaseOrders;
use App\Services\Sales;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class CustomerPurchaseOrderDemoSeeder extends Seeder
{
    public function run(CustomerPurchaseOrders $service, Sales $sales): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('Local demo only.');
        }
        $this->call(DemoTransactionsSeeder::class);
        DB::transaction(function () use ($service, $sales) {
            $stock = DB::table('stock_movements')->groupBy('business_unit_id', 'item_id', 'uom')->havingRaw('SUM(qty) >= 1')
                ->orderBy('business_unit_id')->orderBy('item_id')->orderBy('uom')->firstOrFail(['business_unit_id', 'item_id', 'uom']);
            $unit = DB::table('business_units')->lockForUpdate()->where('id', $stock->business_unit_id)->firstOrFail();
            $actor = DB::table('users')->where('role', 'SUPERADMIN')->firstOrFail()->id;
            $customer = DB::table('customers')->where('business_unit_id', $unit->id)->where('code', 'DEMO-CPO')->first()
                ?? $sales->post($unit, $actor, 'customer', ['code' => 'DEMO-CPO', 'name' => 'Demo PO Pelanggan']);
            if (! DB::table('customer_purchase_orders')->where('customer_id', $customer->id)->where('po_number', 'DEMO-001')->exists()) {
                $service->receive($unit, $actor, ['customer_id' => $customer->id, 'po_number' => 'DEMO-001', 'date' => today()->toDateString(),
                    'requested_delivery_date' => today()->addDay()->toDateString(), 'items' => [['item_id' => $stock->item_id, 'qty' => 1, 'uom' => $stock->uom, 'unit_price' => 35000]]]);
            }
        });
    }
}
