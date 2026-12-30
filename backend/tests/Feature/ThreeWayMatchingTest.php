<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ThreeWayMatchingTest extends TestCase
{
    use RefreshDatabase;

    public function test_vendor_invoice_enforces_per_line_three_way_matching_against_receipts_and_approved_po(): void
    {
        $this->seed(DemoSeeder::class);

        $unit = DB::table('business_units')->where('code', 'BSSP')->firstOrFail();
        $admin = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $unit->id)->firstOrFail();
        $approver = User::where('role', 'APPROVER')->where('business_unit_id', $unit->id)->firstOrFail();
        $vendor = DB::table('vendors')->where('code', 'EXT-PAKAN')->firstOrFail();
        $term = DB::table('payment_terms')->where('name', 'Net 30')->firstOrFail();
        $feed1 = DB::table('items')->where('sku', 'FEED-BR1')->firstOrFail();
        $feed2 = DB::table('items')->where('sku', 'FEED-BR2')->firstOrFail();
        $headers = ['X-Business-Unit-Id' => (string) $unit->id];

        // Create and approve a 2-line PO (both EXEMPT -> gross = qty * unit_price)
        // Line 1: 10 Sak @ 100.00 = 1000.00
        // Line 2: 5 Sak @ 200.00 = 1000.00
        $poId = $this->actingAs($admin)->postJson('/api/v1/purchase-orders', [
            'vendor_id' => $vendor->id,
            'payment_term_id' => $term->id,
            'order_date' => '2026-12-10',
            'items' => [
                ['item_id' => $feed1->id, 'qty' => '10.00', 'uom' => 'Sak', 'unit_price' => '100.00'],
                ['item_id' => $feed2->id, 'qty' => '5.00', 'uom' => 'Sak', 'unit_price' => '200.00'],
            ],
        ], $headers)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'submit'], $headers)->assertOk();
        $this->actingAs($approver)->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'approve'], $headers)->assertOk();

        $detail = $this->actingAs($admin)->getJson("/api/v1/purchase-orders/{$poId}", $headers)->assertOk()->json('data');
        $line1Id = $detail['items'][0]['id'];
        $line2Id = $detail['items'][1]['id'];

        // 1. Regular invoice before ANY receipt must fail (422)
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-3WM-PRE',
            'invoice_date' => '2026-12-11',
            'total_amount' => '400.00',
            'allocations' => [
                ['purchase_order_item_id' => $line1Id, 'gross' => '400.00'],
            ],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['purchase_order']);

        // 2. Receive 4 of 10 Sak on Line 1 ONLY (received gross = 400.00; Line 2 received = 0.00)
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/goods-receipts", [
            'received_date' => '2026-12-12',
            'vendor_delivery_note_no' => 'SJ-001',
            'items' => [
                ['purchase_order_item_id' => $line1Id, 'qty_received' => '4.00'],
            ],
        ], $headers)->assertCreated();

        // 3. Billing Line 2 (0 received) must fail even if total <= 400.00
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-3WM-LINE2',
            'invoice_date' => '2026-12-12',
            'total_amount' => '200.00',
            'allocations' => [
                ['purchase_order_item_id' => $line2Id, 'gross' => '200.00'],
            ],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['allocations']);

        // 4. Billing Line 1 above received value (400.01 > 400.00) must fail
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-3WM-OVER',
            'invoice_date' => '2026-12-12',
            'total_amount' => '400.01',
            'allocations' => [
                ['purchase_order_item_id' => $line1Id, 'gross' => '400.01'],
            ],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['total_amount']);

        // 5. Billing with unit_price higher than approved PO price (105.00 > 100.00) must fail
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-3WM-PRICE',
            'invoice_date' => '2026-12-12',
            'total_amount' => '300.00',
            'allocations' => [
                ['purchase_order_item_id' => $line1Id, 'gross' => '300.00', 'qty_billed' => '3.00', 'unit_price' => '105.00'],
            ],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['allocations']);

        // 6. Billing exact received Line 1 (400.00) succeeds
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-3WM-001',
            'invoice_date' => '2026-12-12',
            'total_amount' => '400.00',
            'allocations' => [
                ['purchase_order_item_id' => $line1Id, 'gross' => '400.00', 'qty_billed' => '4.00', 'unit_price' => '100.00'],
            ],
        ], $headers)->assertCreated();

        // 7. Attempting to bill Line 1 again before another GR must fail
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-3WM-DUP',
            'invoice_date' => '2026-12-13',
            'total_amount' => '100.00',
            'allocations' => [
                ['purchase_order_item_id' => $line1Id, 'gross' => '100.00'],
            ],
        ], $headers)->assertUnprocessable();

        // 8. Receive remaining 6 Sak on Line 1 + 5 Sak on Line 2 -> PO becomes RECEIVED
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/goods-receipts", [
            'received_date' => '2026-12-14',
            'vendor_delivery_note_no' => 'SJ-002',
            'items' => [
                ['purchase_order_item_id' => $line1Id, 'qty_received' => '6.00'],
                ['purchase_order_item_id' => $line2Id, 'qty_received' => '5.00'],
            ],
        ], $headers)->assertCreated();

        // 9. Remaining 1600.00 (600 Line 1 + 1000 Line 2) bills cleanly without manual split
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-3WM-002',
            'invoice_date' => '2026-12-14',
            'total_amount' => '1600.00',
        ], $headers)->assertCreated();

        // 10. Any additional billing beyond 2000.00 fails
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-3WM-EXTRA',
            'invoice_date' => '2026-12-15',
            'total_amount' => '0.01',
        ], $headers)->assertUnprocessable();

        // 11. PO detail exposes exact per-line 3-way matching figures
        $after = $this->actingAs($admin)->getJson("/api/v1/purchase-orders/{$poId}", $headers)->assertOk()->json('data');
        $this->assertSame('1000.00', $after['items'][0]['received_gross']);
        $this->assertSame('1000.00', $after['items'][0]['billed_gross']);
        $this->assertSame('0.00', $after['items'][0]['remaining_billable_gross']);
    }

    public function test_service_po_supports_three_way_matching_without_creating_warehouse_stock(): void
    {
        $this->seed(DemoSeeder::class);

        $unit = DB::table('business_units')->where('code', 'MMM')->firstOrFail();
        $admin = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $unit->id)->firstOrFail();
        $approver = User::where('role', 'APPROVER')->where('business_unit_id', $unit->id)->firstOrFail();
        $vendor = DB::table('vendors')->where('code', 'EXT-COLD')->firstOrFail();
        $term = DB::table('payment_terms')->where('name', 'Net 14')->firstOrFail();
        $service = DB::table('items')->where('sku', 'LOG-COLD')->firstOrFail();
        $headers = ['X-Business-Unit-Id' => (string) $unit->id];

        $poId = $this->actingAs($admin)->postJson('/api/v1/purchase-orders', [
            'vendor_id' => $vendor->id,
            'payment_term_id' => $term->id,
            'order_date' => '2026-12-10',
            'items' => [
                ['item_id' => $service->id, 'qty' => '2.00', 'uom' => 'Trip', 'unit_price' => '1000000.00'],
            ],
        ], $headers)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'submit'], $headers)->assertOk();
        $this->actingAs($approver)->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'approve'], $headers)->assertOk();

        $detail = $this->actingAs($admin)->getJson("/api/v1/purchase-orders/{$poId}", $headers)->assertOk()->json('data');
        $lineId = $detail['items'][0]['id'];
        $poTotal = $detail['total_amount'];

        // Accept 1 of 2 trips -> does NOT create warehouse stock
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/goods-receipts", [
            'received_date' => '2026-12-11',
            'items' => [['purchase_order_item_id' => $lineId, 'qty_received' => '1.00']],
        ], $headers)->assertCreated();

        $this->assertDatabaseMissing('stock_movements', ['business_unit_id' => $unit->id, 'item_id' => $service->id]);

        // Billing full 2 trips must fail; billing 1 trip succeeds
        $half = bcdiv((string) $poTotal, '2', 2);
        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-SVC-FULL',
            'invoice_date' => '2026-12-11',
            'total_amount' => $poTotal,
        ], $headers)->assertUnprocessable();

        $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-SVC-HALF',
            'invoice_date' => '2026-12-11',
            'total_amount' => $half,
        ], $headers)->assertCreated();
    }
}
