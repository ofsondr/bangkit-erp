<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Spatie\LaravelPdf\Facades\Pdf;
use Tests\TestCase;

class O2cPartialReturnCreditNoteTest extends TestCase
{
    use RefreshDatabase;

    public function test_two_partial_shipments_partial_returns_and_credit_note_reconcile_stock_ar_and_vat(): void
    {
        $this->seed(DemoSeeder::class);

        $unit = DB::table('business_units')->where('code', 'BMU')->firstOrFail();
        $otherUnit = DB::table('business_units')->where('code', 'GSS')->firstOrFail();
        $admin = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $unit->id)->firstOrFail();
        $approver = User::where('role', 'APPROVER')->where('business_unit_id', $unit->id)->firstOrFail();
        $owner = User::where('role', 'OWNER')->firstOrFail();
        $headers = ['X-Business-Unit-Id' => (string) $unit->id];

        // Create a taxable SALES_GOODS item (STANDARD 11% PPN) so VAT adjustment on Credit Note is verified
        $itemId = $this->actingAs($owner)->postJson('/api/v1/admin/items', [
            'sku' => 'O2C-TEST-TAX',
            'name' => 'Ayam Olahan Uji O2C',
            'category' => 'OTHER',
            'item_type' => 'SALES_GOODS',
            'tax_code' => 'STANDARD',
            'default_uom' => 'Kg',
            'is_active' => true,
        ])->assertCreated()->json('data.id');

        // Seed 20.00 Kg approved opening balance at MAIN/MAIN
        $adjId = $this->actingAs($admin)->postJson('/api/v1/inventory/adjustments', [
            'reference' => (string) Str::uuid(),
            'type' => 'OPENING_BALANCE',
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'item_id' => $itemId,
            'uom' => 'Kg',
            'qty' => '20.00',
            'date' => '2026-12-01',
            'reason' => 'Saldo awal uji O2C parsial',
        ], $headers)->assertCreated()->json('id');

        $this->actingAs($approver)->postJson("/api/v1/inventory/adjustments/{$adjId}/transition", [
            'action' => 'approve',
        ], $headers)->assertOk();

        // Create external customer & 10.00 Kg Sales Order @ 100.00 (subtotal 1000, PPN 11% = 110, total 1110)
        $customerId = $this->actingAs($admin)->postJson('/api/v1/customers', [
            'name' => 'Restoran Parsial',
        ], $headers)->assertCreated()->json('data.id');

        $soId = $this->actingAs($admin)->postJson('/api/v1/sales-orders', [
            'date' => '2026-12-05',
            'customer_id' => $customerId,
            'items' => [
                ['item_id' => $itemId, 'qty' => '10.00', 'uom' => 'Kg', 'unit_price' => '100.00'],
            ],
        ], $headers)->assertCreated()->json('data.id');

        $soLineId = DB::table('sales_order_items')->where('sales_order_id', $soId)->value('id');

        // Shipment #1: partial 4.00 Kg
        $ship1 = $this->actingAs($admin)->postJson("/api/v1/sales-orders/{$soId}/shipments", [
            'date' => '2026-12-06',
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'items' => [
                ['sales_order_item_id' => $soLineId, 'qty' => '4.00'],
            ],
        ], $headers)->assertCreated()->json('data');

        // Shipment #2 exceeding remaining 6.00 Kg must fail (7.00 > 6.00)
        $this->actingAs($admin)->postJson("/api/v1/sales-orders/{$soId}/shipments", [
            'date' => '2026-12-07',
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'items' => [
                ['sales_order_item_id' => $soLineId, 'qty' => '7.00'],
            ],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['items']);

        // Shipment #2: remaining 6.00 Kg -> stock goes 20 - 4 - 6 = 10.00 Kg
        $ship2 = $this->actingAs($admin)->postJson("/api/v1/sales-orders/{$soId}/shipments", [
            'date' => '2026-12-07',
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'items' => [
                ['sales_order_item_id' => $soLineId, 'qty' => '6.00'],
            ],
        ], $headers)->assertCreated()->json('data');

        // Attempting a 3rd shipment when 0 remains must fail
        $this->actingAs($admin)->postJson("/api/v1/sales-orders/{$soId}/shipments", [
            'date' => '2026-12-08',
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
        ], $headers)->assertUnprocessable();

        // Pre-invoice partial return on Shipment #1: return 1.00 Kg out of 4.00 Kg -> net billable = 3.00 Kg
        $ret1 = $this->actingAs($admin)->postJson("/api/v1/shipments/{$ship1['id']}/returns", [
            'date' => '2026-12-08',
            'reason' => 'Kemasan sobek 1 Kg sebelum invoice',
            'items' => [
                ['sales_order_item_id' => $soLineId, 'qty' => '1.00'],
            ],
        ], $headers)->assertCreated()->json('data');
        $this->assertNull($ret1['credit_note']);

        // Returning more than remaining delivered on Shipment #1 (3.01 > 3.00) must fail
        $this->actingAs($admin)->postJson("/api/v1/shipments/{$ship1['id']}/returns", [
            'date' => '2026-12-08',
            'reason' => 'Over return test',
            'items' => [
                ['sales_order_item_id' => $soLineId, 'qty' => '3.01'],
            ],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['items']);

        // Invoice Shipment #1 -> bills ONLY net 3.00 Kg (subtotal 300.00 + PPN 33.00 = 333.00)
        $inv1 = $this->actingAs($admin)->postJson("/api/v1/shipments/{$ship1['id']}/sales-invoices", [
            'date' => '2026-12-09',
            'due_date' => '2026-12-23',
        ], $headers)->assertCreated()->json('data');
        $this->assertEquals(333.0, (float) $inv1['total_amount']);
        $this->assertEquals(33.0, (float) $inv1['tax_amount']);

        // Invoice Shipment #2 -> bills full 6.00 Kg (subtotal 600.00 + PPN 66.00 = 666.00)
        $inv2 = $this->actingAs($admin)->postJson("/api/v1/shipments/{$ship2['id']}/sales-invoices", [
            'date' => '2026-12-09',
            'due_date' => '2026-12-23',
        ], $headers)->assertCreated()->json('data');
        $this->assertEquals(666.0, (float) $inv2['total_amount']);
        $this->assertEquals(66.0, (float) $inv2['tax_amount']);

        // Post-invoice partial return on Shipment #2: return 2.00 Kg -> automatically issues Credit Note for 222.00 (subtotal 200 + PPN 22)
        $ret2 = $this->actingAs($admin)->postJson("/api/v1/shipments/{$ship2['id']}/returns", [
            'date' => '2026-12-10',
            'reason' => 'Kualitas tidak sesuai 2 Kg pasca invoice',
            'items' => [
                ['sales_order_item_id' => $soLineId, 'qty' => '2.00'],
            ],
        ], $headers)->assertCreated()->json('data');

        $this->assertNotNull($ret2['credit_note']);
        $cnId = $ret2['credit_note']['id'];
        $this->assertEquals(200.0, (float) $ret2['credit_note']['subtotal']);
        $this->assertEquals(22.0, (float) $ret2['credit_note']['tax_amount']);
        $this->assertEquals(222.0, (float) $ret2['credit_note']['total_amount']);
        $this->assertDatabaseHas('sales_invoices', [
            'id' => $inv2['id'],
            'credit_note_amount' => 222.00,
        ]);

        // Payment receipt on Invoice #2 exceeding net balance (666 - 222 = 444.00) must fail
        $this->actingAs($admin)->postJson("/api/v1/sales-invoices/{$inv2['id']}/receipts", [
            'date' => '2026-12-11',
            'amount' => '444.01',
        ], $headers)->assertUnprocessable();

        // Paying exact net balance 444.00 succeeds; post-payment further return that would drop net below paid fails
        $this->actingAs($admin)->postJson("/api/v1/sales-invoices/{$inv2['id']}/receipts", [
            'date' => '2026-12-11',
            'amount' => '444.00',
        ], $headers)->assertCreated();

        $this->actingAs($admin)->postJson("/api/v1/shipments/{$ship2['id']}/returns", [
            'date' => '2026-12-12',
            'reason' => 'Retur melebihi sisa belum dibayar',
            'items' => [
                ['sales_order_item_id' => $soLineId, 'qty' => '1.00'],
            ],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['items']);

        // Stock balance must reconcile: 20 - 4 - 6 + 1 + 2 = 13.00 Kg
        $balance = collect($this->actingAs($admin)->getJson('/api/v1/inventory/balances', $headers)->assertOk()->json('data'))
            ->first(fn (array $row) => (int) $row['item_id'] === $itemId);
        $this->assertSame('13.00', $balance['balance']);

        // SO detail shows exact progress: ordered 10, shipped 10, returned 3, remaining 0, 2 shipments, 2 returns, 2 invoices, 1 credit note
        $soDetail = $this->actingAs($admin)->getJson("/api/v1/sales-orders/{$soId}", $headers)->assertOk()->json('data');
        $this->assertSame('10.00', $soDetail['items'][0]['qty_shipped']);
        $this->assertSame('3.00', $soDetail['items'][0]['qty_returned']);
        $this->assertSame('0.00', $soDetail['items'][0]['qty_remaining']);
        $this->assertCount(2, $soDetail['shipments']);
        $this->assertCount(2, $soDetail['sales_returns']);
        $this->assertCount(2, $soDetail['sales_invoices']);
        $this->assertCount(1, $soDetail['sales_credit_notes']);

        // AR Aging shows ONLY Invoice #1 unpaid balance (333.00); Invoice #2 net balance is 0.00
        $aging = $this->actingAs($admin)->getJson('/api/v1/dashboard/ar-aging', $headers)->assertOk()->json('data');
        $totalAr = bcadd(bcadd($aging['current'], $aging['days_1_30'], 2), bcadd($aging['days_31_60'], $aging['over_60'], 2), 2);
        $this->assertSame('333.00', $totalAr);

        // Monthly closing VAT Output = 33 + 66 - 22 = 77.00, and closing totals include AR_CREDIT_NOTE
        $closing = $this->actingAs($admin)->getJson('/api/v1/closing/report?period=2026-12', $headers)->assertOk()->json();
        $this->assertSame('77.00', $closing['vat']['output']);
        $this->assertTrue(collect($closing['totals'])->contains(fn (array $t) => $t['kind'] === 'AR_CREDIT_NOTE' && $t['amount'] === '222.00'));

        // Credit note list & PDF endpoint work and enforce PT isolation
        $this->actingAs($admin)->getJson('/api/v1/sales-credit-notes', $headers)->assertOk()->assertJsonCount(1, 'data');

        Pdf::fake();
        $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $otherUnit->id)
            ->get("/api/v1/sales-credit-notes/{$cnId}/pdf")
            ->assertNotFound();

        $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unit->id)
            ->get("/api/v1/sales-credit-notes/{$cnId}/pdf")
            ->assertOk();
    }
}
