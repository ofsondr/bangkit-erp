<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class StockReservationTest extends TestCase
{
    use RefreshDatabase;

    public function test_last_stock_reservation_blocks_competing_requests_and_supports_single_release_or_fulfill(): void
    {
        $this->seed(DemoSeeder::class);

        $unit = DB::table('business_units')->where('code', 'BMU')->firstOrFail();
        $otherUnit = DB::table('business_units')->where('code', 'GSS')->firstOrFail();
        $admin = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $unit->id)->firstOrFail();
        $approver = User::where('role', 'APPROVER')->where('business_unit_id', $unit->id)->firstOrFail();
        $sbb = DB::table('items')->where('sku', 'SBB')->firstOrFail();
        $service = DB::table('items')->where('item_type', 'SERVICE')->firstOrFail();
        $headers = ['X-Business-Unit-Id' => (string) $unit->id];

        // Seed 10.00 Kg SBB at MAIN/MAIN via approved opening balance
        $adjId = $this->actingAs($admin)->postJson('/api/v1/inventory/adjustments', [
            'reference' => (string) Str::uuid(),
            'type' => 'OPENING_BALANCE',
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'item_id' => $sbb->id,
            'uom' => 'Kg',
            'qty' => '10.00',
            'date' => '2026-12-30',
            'reason' => 'Saldo awal stok SBB untuk uji reservasi',
        ], $headers)->assertCreated()->json('id');

        $this->actingAs($approver)->postJson("/api/v1/inventory/adjustments/{$adjId}/transition", [
            'action' => 'approve',
        ], $headers)->assertOk();

        // Service item cannot be reserved
        $this->actingAs($admin)->postJson('/api/v1/inventory/reservations', [
            'reference' => (string) Str::uuid(),
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'item_id' => $service->id,
            'uom' => $service->default_uom,
            'qty' => '1.00',
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['item_id']);

        // Create two customers & two Sales Orders competing for the last 10 Kg
        $custId = $this->actingAs($admin)->postJson('/api/v1/customers', ['name' => 'Restoran A'], $headers)
            ->assertCreated()->json('data.id');
        $so1 = $this->actingAs($admin)->postJson('/api/v1/sales-orders', [
            'date' => '2026-12-30',
            'customer_id' => $custId,
            'items' => [['item_id' => $sbb->id, 'qty' => '7.00', 'uom' => 'Kg', 'unit_price' => '35000']],
        ], $headers)->assertCreated()->json('data.id');
        $so2 = $this->actingAs($admin)->postJson('/api/v1/sales-orders', [
            'date' => '2026-12-30',
            'customer_id' => $custId,
            'items' => [['item_id' => $sbb->id, 'qty' => '5.00', 'uom' => 'Kg', 'unit_price' => '35000']],
        ], $headers)->assertCreated()->json('data.id');

        // First reservation locks 7.00 Kg for SO1 (idempotent on same reference)
        $resRef = (string) Str::uuid();
        $resPayload = [
            'reference' => $resRef,
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'item_id' => $sbb->id,
            'uom' => 'Kg',
            'qty' => '7.00',
            'sales_order_id' => $so1,
            'notes' => 'Alokasi pesanan prioritas',
        ];
        $res1 = $this->actingAs($admin)->postJson('/api/v1/inventory/reservations', $resPayload, $headers)
            ->assertCreated()
            ->assertJsonPath('status', 'ACTIVE')
            ->assertJsonPath('remaining_qty', '7.00')
            ->json('id');

        $this->actingAs($admin)->postJson('/api/v1/inventory/reservations', $resPayload, $headers)
            ->assertOk()
            ->assertJsonPath('id', $res1);

        // Balance endpoint shows on_hand 10.00, reserved 7.00, available 3.00
        $balanceRow = collect($this->actingAs($admin)->getJson('/api/v1/inventory/balances', $headers)->assertOk()->json('data'))
            ->first(fn (array $row) => $row['site'] === 'MAIN' && $row['warehouse'] === 'MAIN' && (int) $row['item_id'] === (int) $sbb->id);
        $this->assertSame('10.00', $balanceRow['balance']);
        $this->assertSame('7.00', $balanceRow['reserved_qty']);
        $this->assertSame('3.00', $balanceRow['available_qty']);

        // Competing reservation for 5.00 Kg fails (only 3.00 available)
        $this->actingAs($admin)->postJson('/api/v1/inventory/reservations', [
            'reference' => (string) Str::uuid(),
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'item_id' => $sbb->id,
            'uom' => 'Kg',
            'qty' => '5.00',
            'sales_order_id' => $so2,
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['qty']);

        // Competing SO2 shipment of 5.00 Kg fails because 7.00 Kg is reserved for SO1
        $this->actingAs($admin)->postJson("/api/v1/sales-orders/{$so2}/shipments", [
            'date' => '2026-12-30',
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['warehouse']);

        // Competing stock transfer of 5.00 Kg fails because only 3.00 Kg is unreserved
        $this->actingAs($admin)->postJson('/api/v1/inventory/transfers', [
            'reference' => (string) Str::uuid(),
            'from_site' => 'MAIN',
            'from_warehouse' => 'MAIN',
            'to_site' => 'MAIN',
            'to_warehouse' => 'COLD01',
            'destination_unit_id' => $unit->id,
            'item_id' => $sbb->id,
            'uom' => 'Kg',
            'qty' => '5.00',
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['qty']);

        // Competing ADJUSTMENT_OUT of 5.00 Kg fails because only 3.00 Kg is available
        $this->actingAs($admin)->postJson('/api/v1/inventory/adjustments', [
            'reference' => (string) Str::uuid(),
            'type' => 'ADJUSTMENT_OUT',
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'item_id' => $sbb->id,
            'uom' => 'Kg',
            'qty' => '5.00',
            'date' => '2026-12-30',
            'reason' => 'Pengurangan melebihi stok bebas',
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['qty']);

        // SO1 CAN ship its own reserved 7.00 Kg, which automatically fulfills reservation #1
        $this->actingAs($admin)->postJson("/api/v1/sales-orders/{$so1}/shipments", [
            'date' => '2026-12-30',
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
        ], $headers)->assertCreated();

        $this->assertDatabaseHas('stock_reservations', [
            'id' => $res1,
            'status' => 'FULFILLED',
            'fulfilled_qty' => 7.00,
        ]);

        // Fulfilled reservation cannot be released or fulfilled again (409)
        $this->actingAs($admin)->postJson("/api/v1/inventory/reservations/{$res1}/release", [], $headers)->assertConflict();
        $this->actingAs($admin)->postJson("/api/v1/inventory/reservations/{$res1}/fulfill", [], $headers)->assertConflict();

        // Reserve remaining 3.00 Kg, then release it once -> cannot release twice or fulfill after release
        $res2 = $this->actingAs($admin)->postJson('/api/v1/inventory/reservations', [
            'reference' => (string) Str::uuid(),
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'item_id' => $sbb->id,
            'uom' => 'Kg',
            'qty' => '3.00',
        ], $headers)->assertCreated()->json('id');

        // Cross-PT isolation on reservation release
        $otherHeaders = ['X-Business-Unit-Id' => (string) $otherUnit->id];
        $this->actingAs(User::where('role', 'OWNER')->firstOrFail())
            ->postJson("/api/v1/inventory/reservations/{$res2}/release", [], $otherHeaders)
            ->assertNotFound();

        $this->actingAs($admin)->postJson("/api/v1/inventory/reservations/{$res2}/release", [], $headers)
            ->assertOk()
            ->assertJsonPath('status', 'RELEASED')
            ->assertJsonPath('remaining_qty', '0.00');

        $this->actingAs($admin)->postJson("/api/v1/inventory/reservations/{$res2}/release", [], $headers)->assertConflict();
        $this->actingAs($admin)->postJson("/api/v1/inventory/reservations/{$res2}/fulfill", [], $headers)->assertConflict();
    }
}
