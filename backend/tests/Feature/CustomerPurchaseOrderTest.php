<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\CustomerPurchaseOrderDemoSeeder;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CustomerPurchaseOrderTest extends TestCase
{
    use RefreshDatabase;

    public function test_intake_validation_rejection_and_idempotent_conversion(): void
    {
        $this->seed(DemoSeeder::class);
        $this->seed(CustomerPurchaseOrderDemoSeeder::class);
        $this->seed(CustomerPurchaseOrderDemoSeeder::class);
        $this->assertDatabaseCount('customer_purchase_orders', 1);
        $po = DB::table('customer_purchase_orders')->first();
        $headers = ['X-Business-Unit-Id' => $po->business_unit_id];
        $this->actingAs(User::where('role', 'SUPERADMIN')->firstOrFail());
        $url = '/api/v1/customer-purchase-orders';
        $line = json_decode($po->items, true)[0];
        $data = ['date' => $po->date, 'requested_delivery_date' => $po->requested_delivery_date, 'customer_id' => $po->customer_id,
            'po_number' => 'API-002', 'attachment' => ['name' => 'pesanan.pdf'], 'items' => [array_intersect_key($line, array_flip(['item_id', 'qty', 'unit_price', 'uom']))]];
        $id = $this->postJson($url, $data, $headers)->assertCreated()->assertJsonPath('data.attachment.name', 'pesanan.pdf')->json('data.id');
        $this->postJson($url, $data, $headers)->assertUnprocessable();
        $this->postJson("$url/$id/reject", ['reason' => 'Pesanan dibatalkan'], $headers)->assertOk()->assertJsonPath('data.status', 'DITOLAK');
        $this->postJson("$url/$id/convert", [], $headers)->assertConflict();
        $path = "$url/$po->id";
        $this->getJson($path, ['X-Business-Unit-Id' => DB::table('business_units')->where('id', '!=', $po->business_unit_id)->value('id')])->assertNotFound();
        $this->getJson("$url?convertible=1", $headers)->assertOk()->assertJsonCount(0, 'data');
        $this->postJson("$path/convert", [], $headers)->assertConflict();
        $this->assertDatabaseMissing('sales_orders', ['customer_purchase_order_id' => $po->id]);
        $this->postJson("$path/validate", [], $headers)->assertOk()->assertJsonPath('data.status', 'VALIDASI');
        $this->getJson("$url?convertible=1", $headers)->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.status', 'VALIDASI');
        $order = $this->postJson("$path/convert", [], $headers)->assertOk()->json('data.id');
        $this->postJson("$path/convert", [], $headers)->assertOk()->assertJsonPath('data.id', $order);
        $this->assertDatabaseHas('sales_orders', ['id' => $order, 'customer_purchase_order_id' => $po->id, 'total_amount' => $po->total_amount]);
        $this->assertDatabaseHas('sales_order_items', ['sales_order_id' => $order, ...$line]);
        $this->getJson($path, $headers)->assertOk()->assertJsonPath('data.status', 'TERKONVERSI');
        $this->getJson("$url?convertible=1", $headers)->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/sales-orders', $headers)->assertOk()
            ->assertJsonPath('data.0.id', $order)
            ->assertJsonPath('data.0.customer_purchase_order_id', $po->id)
            ->assertJsonPath('data.0.customer_po_number', $po->po_number);
        $this->getJson("/api/v1/sales-orders/$order", $headers)->assertOk()
            ->assertJsonPath('data.customer_po_number', $po->po_number);
        $data['items'][0]['qty'] = '999999';
        $data['po_number'] = 'SHORT';
        $short = $this->postJson($url, $data, $headers)->assertCreated()->json('data.id');
        $this->postJson("$url/$short/validate", [], $headers)->assertUnprocessable();
        $this->assertDatabaseMissing('sales_orders', ['customer_purchase_order_id' => $short]);
        $date = today()->subDays(3)->toDateString();
        $data['items'][0]['qty'] = 1;
        $sale = $this->postJson('/api/v1/sales-orders', ['date' => $date, 'customer_id' => $po->customer_id, 'items' => $data['items']], $headers)->assertCreated()->json('data.id');
        $this->getJson("/api/v1/sales-orders/$sale", $headers)->assertOk()
            ->assertJsonPath('data.customer_purchase_order_id', null)
            ->assertJsonPath('data.customer_po_number', null);
        $shipment = $this->postJson("/api/v1/sales-orders/$sale/shipments", ['date' => $date], $headers)->assertCreated()->json('data.id');
        $this->postJson("/api/v1/shipments/$shipment/sales-invoices", ['date' => $date, 'due_date' => $date], $headers)->assertCreated();
        $data['po_number'] = 'OVERDUE';
        $blocked = $this->postJson($url, $data, $headers)->assertCreated()->json('data.id');
        $this->postJson("$url/$blocked/validate", [], $headers)->assertUnprocessable()->assertJsonPath('message', 'Pelanggan memiliki tagihan jatuh tempo.');

    }
}
