<?php

namespace Database\Seeders;

use App\Services\CustomerPurchaseOrders;
use App\Services\ItemClassification;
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
            if (DB::table('customer_purchase_orders')->where('po_number', 'DEMO-001')->exists()) {
                return;
            }
            $stock = DB::table('stock_movements')
                ->join('items', 'items.id', '=', 'stock_movements.item_id')
                ->where('items.is_active', true)
                ->where('items.item_type', ItemClassification::SALES_GOODS)
                ->where('items.is_sellable', true)
                ->groupBy('stock_movements.business_unit_id', 'stock_movements.item_id', 'stock_movements.uom')
                ->havingRaw('SUM(stock_movements.qty) >= 1')
                ->orderBy('stock_movements.business_unit_id')
                ->orderBy('stock_movements.item_id')
                ->orderBy('stock_movements.uom')
                ->firstOrFail(['stock_movements.business_unit_id', 'stock_movements.item_id', 'stock_movements.uom']);
            $unit = DB::table('business_units')->lockForUpdate()->where('id', $stock->business_unit_id)->firstOrFail();
            $actor = DB::table('users')->where('role', 'SUPERADMIN')->firstOrFail()->id;
            $customer = DB::table('customers')->where('business_unit_id', $unit->id)->where('code', 'DEMO-CPO')->first()
                ?? $sales->post($unit, $actor, 'customer', ['code' => 'DEMO-CPO', 'name' => 'Demo PO Pelanggan']);
            $service->receive($unit, $actor, ['customer_id' => $customer->id, 'po_number' => 'DEMO-001', 'date' => today()->toDateString(),
                'requested_delivery_date' => today()->addDay()->toDateString(), 'items' => [['item_id' => $stock->item_id, 'qty' => 1, 'uom' => $stock->uom, 'unit_price' => 35000]]]);
        });
    }
}
