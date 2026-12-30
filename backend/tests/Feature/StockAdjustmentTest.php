<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class StockAdjustmentTest extends TestCase
{
    use RefreshDatabase;

    public function test_service_items_cannot_be_posted_through_manual_inventory_routes(): void
    {
        $this->seed(DemoSeeder::class);
        $unit = DB::table('business_units')->orderBy('id')->firstOrFail();
        $item = DB::table('items')->where('is_active', true)->firstOrFail();
        DB::table('items')->where('id', $item->id)->update(['item_type' => 'SERVICE']);
        $this->actingAs(User::where('role', 'OWNER')->firstOrFail())
            ->withHeader('X-Business-Unit-Id', (string) $unit->id);
        $payload = ['reference' => (string) Str::uuid(), 'item_id' => $item->id, 'uom' => $item->default_uom, 'qty' => '1.00'];
        foreach (['OPENING_BALANCE', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT'] as $type) {
            $this->postJson('/api/v1/inventory/adjustments', [
                ...$payload, 'site' => 'FARM01', 'warehouse' => 'A', 'type' => $type, 'reason' => 'Uji jasa',
            ])->assertUnprocessable()->assertJsonValidationErrors('item_id');
        }
        $this->postJson('/api/v1/inventory/transfers', [
            ...$payload, 'from_site' => 'FARM01', 'from_warehouse' => 'A',
            'to_site' => 'FARM01', 'to_warehouse' => 'B', 'destination_unit_id' => $unit->id,
        ])->assertUnprocessable()->assertJsonValidationErrors('item_id');
        $this->assertDatabaseMissing('stock_adjustments', ['reference' => $payload['reference']]);
        $this->assertDatabaseMissing('stock_transfers', ['reference' => $payload['reference']]);
    }

    public function test_opening_balance_and_adjustments_update_balances_movements_and_audit_trail(): void
    {
        $this->seed(DemoSeeder::class);

        $owner = User::where('role', 'OWNER')->firstOrFail();
        $unit = DB::table('business_units')->orderBy('id')->firstOrFail();
        $item = DB::table('items')->where('is_active', true)->orderBy('id')->firstOrFail();

        $openingRef = (string) Str::uuid();
        $openingPayload = [
            'reference' => $openingRef,
            'type' => 'OPENING_BALANCE',
            'site' => 'FARM01',
            'warehouse' => 'WH_UTAMA',
            'item_id' => $item->id,
            'uom' => $item->default_uom,
            'qty' => '120.50',
            'date' => '2026-12-30',
            'reason' => 'Saldo awal stok hasil opname awal go-live',
        ];

        $created = $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unit->id)
            ->postJson('/api/v1/inventory/adjustments', $openingPayload)
            ->assertCreated()
            ->assertJsonPath('type', 'OPENING_BALANCE')
            ->assertJsonPath('qty', '120.50')
            ->assertJsonPath('before_balance', '0.00')
            ->assertJsonPath('after_balance', '120.50')
            ->assertJsonPath('reason', 'Saldo awal stok hasil opname awal go-live')
            ->assertJsonPath('created_by', $owner->id)
            ->assertJsonPath('created_by_name', $owner->name);

        $openingId = (int) $created->json('id');
        $this->assertNotEmpty($created->json('created_at'));

        // Idempotent replay with same reference returns 200 without duplicating stock
        $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unit->id)
            ->postJson('/api/v1/inventory/adjustments', $openingPayload)
            ->assertOk()
            ->assertJsonPath('id', $openingId);

        // Conflicting payload with same reference returns 409
        $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unit->id)
            ->postJson('/api/v1/inventory/adjustments', [
                ...$openingPayload,
                'qty' => '99.00',
            ])
            ->assertConflict();

        // ADJUSTMENT_IN adds stock
        $inRes = $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unit->id)
            ->postJson('/api/v1/inventory/adjustments', [
                'reference' => (string) Str::uuid(),
                'type' => 'ADJUSTMENT_IN',
                'site' => 'FARM01',
                'warehouse' => 'WH_UTAMA',
                'item_id' => $item->id,
                'uom' => $item->default_uom,
                'qty' => '30.25',
                'date' => '2026-12-30',
                'reason' => 'Selisih lebih hasil hitung fisik mingguan',
            ])
            ->assertCreated()
            ->assertJsonPath('qty', '30.25')
            ->assertJsonPath('before_balance', '120.50')
            ->assertJsonPath('after_balance', '150.75');

        // ADJUSTMENT_OUT subtracts stock
        $outRes = $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unit->id)
            ->postJson('/api/v1/inventory/adjustments', [
                'reference' => (string) Str::uuid(),
                'type' => 'ADJUSTMENT_OUT',
                'site' => 'FARM01',
                'warehouse' => 'WH_UTAMA',
                'item_id' => $item->id,
                'uom' => $item->default_uom,
                'qty' => '20.75',
                'date' => '2026-12-30',
                'reason' => 'Barang rusak karena kelembapan gudang',
            ])
            ->assertCreated()
            ->assertJsonPath('qty', '-20.75')
            ->assertJsonPath('before_balance', '150.75')
            ->assertJsonPath('after_balance', '130.00');

        // Over-deduction is rejected with 422
        $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unit->id)
            ->postJson('/api/v1/inventory/adjustments', [
                'reference' => (string) Str::uuid(),
                'type' => 'ADJUSTMENT_OUT',
                'site' => 'FARM01',
                'warehouse' => 'WH_UTAMA',
                'item_id' => $item->id,
                'uom' => $item->default_uom,
                'qty' => '500.00',
                'date' => '2026-12-30',
                'reason' => 'Tes pengurangan melebihi saldo',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['qty']);

        // Balance reflects net 130.00
        $balanceRes = $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unit->id)
            ->getJson('/api/v1/inventory/balances')
            ->assertOk();

        $matchingBalance = collect($balanceRes->json('data'))->first(fn (array $row) => $row['site'] === 'FARM01'
            && $row['warehouse'] === 'WH_UTAMA'
            && (int) $row['item_id'] === (int) $item->id
            && $row['uom'] === $item->default_uom
        );
        $this->assertNotNull($matchingBalance);
        $this->assertEquals(130.0, (float) $matchingBalance['balance']);

        // Movements include all three adjustment entries with reason and user audit
        $movementsRes = $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unit->id)
            ->getJson('/api/v1/inventory/movements')
            ->assertOk();

        $movements = collect($movementsRes->json('data'));
        $this->assertTrue($movements->contains(fn (array $m) => $m['kind'] === 'OPENING_BALANCE'
            && (int) $m['document_id'] === $openingId
            && $m['reason'] === 'Saldo awal stok hasil opname awal go-live'
            && $m['created_by_name'] === $owner->name
        ));
        $this->assertTrue($movements->contains(fn (array $m) => $m['kind'] === 'ADJUSTMENT_IN'
            && (int) $m['document_id'] === (int) $inRes->json('id')
        ));
        $this->assertTrue($movements->contains(fn (array $m) => $m['kind'] === 'ADJUSTMENT_OUT'
            && (int) $m['document_id'] === (int) $outRes->json('id')
            && (float) $m['qty'] === -20.75
        ));

        // Adjustments list endpoint returns history and summary
        $listRes = $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unit->id)
            ->getJson('/api/v1/inventory/adjustments')
            ->assertOk()
            ->assertJsonPath('summary.total_count', 3)
            ->assertJsonPath('summary.opening_balance_count', 1)
            ->assertJsonPath('summary.adjustment_in_count', 1)
            ->assertJsonPath('summary.adjustment_out_count', 1)
            ->assertJsonPath('summary.total_in_qty', '150.75')
            ->assertJsonPath('summary.total_out_qty', '20.75');
        $this->assertCount(3, $listRes->json('data'));

        // Audit logs recorded for all 3 operations
        $auditCount = DB::table('audit_logs')
            ->where('business_unit_id', $unit->id)
            ->where('auditable_type', 'StockAdjustment')
            ->where('user_id', $owner->id)
            ->count();
        $this->assertSame(3, $auditCount);

        // Analytics includes adjustment kinds cleanly
        $analyticsRes = $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unit->id)
            ->getJson('/api/v1/inventory/analytics?days=90')
            ->assertOk();
        $kinds = collect($analyticsRes->json('movement_by_kind'))->pluck('kind')->all();
        $this->assertContains('OPENING_BALANCE', $kinds);
        $this->assertContains('ADJUSTMENT_IN', $kinds);
        $this->assertContains('ADJUSTMENT_OUT', $kinds);

        DB::table('stock_adjustments')->where('id', $openingId)->update(['uom' => 'PALLET']);
        $summary = $this->getJson('/api/v1/inventory/adjustments')->assertOk()->json('summary');
        $this->assertNull($summary['total_in_qty']);
        $this->assertNull($summary['total_out_qty']);
        $this->assertCount(2, $summary['by_uom']);
        $this->assertSame('0.00', collect($summary['by_uom'])->keyBy('uom')['PALLET']['total_out_qty']);
    }

    public function test_stock_adjustment_validates_required_reason_and_enforces_unit_and_role_permissions(): void
    {
        $this->seed(DemoSeeder::class);

        $units = DB::table('business_units')->orderBy('id')->get();
        $unitA = $units[0];
        $unitB = $units[1];
        $item = DB::table('items')->where('is_active', true)->orderBy('id')->firstOrFail();

        $adminUnitA = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $unitA->id)->firstOrFail();
        $financeHolding = User::where('role', 'FINANCE_HOLDING')->firstOrFail();

        $basePayload = [
            'reference' => (string) Str::uuid(),
            'type' => 'OPENING_BALANCE',
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'item_id' => $item->id,
            'uom' => $item->default_uom,
            'qty' => '50',
            'date' => '2026-12-30',
        ];

        // Missing reason -> 422
        $this->actingAs($adminUnitA)
            ->withHeader('X-Business-Unit-Id', (string) $unitA->id)
            ->postJson('/api/v1/inventory/adjustments', $basePayload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason']);

        // Whitespace / too short reason -> 422
        $this->actingAs($adminUnitA)
            ->withHeader('X-Business-Unit-Id', (string) $unitA->id)
            ->postJson('/api/v1/inventory/adjustments', [...$basePayload, 'reason' => '  '])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason']);

        // ADMIN_UNIT can record adjustment for own PT
        $this->actingAs($adminUnitA)
            ->withHeader('X-Business-Unit-Id', (string) $unitA->id)
            ->postJson('/api/v1/inventory/adjustments', [...$basePayload, 'reason' => 'Saldo awal gudang unit A'])
            ->assertCreated();

        // ADMIN_UNIT cannot record or view adjustment for another PT
        $this->actingAs($adminUnitA)
            ->withHeader('X-Business-Unit-Id', (string) $unitB->id)
            ->postJson('/api/v1/inventory/adjustments', [
                ...$basePayload,
                'reference' => (string) Str::uuid(),
                'reason' => 'Tidak boleh lintas PT',
            ])
            ->assertForbidden();

        $this->actingAs($adminUnitA)
            ->withHeader('X-Business-Unit-Id', (string) $unitB->id)
            ->getJson('/api/v1/inventory/adjustments')
            ->assertForbidden();

        // FINANCE_HOLDING can view adjustments, but cannot create them
        $this->actingAs($financeHolding)
            ->withHeader('X-Business-Unit-Id', (string) $unitA->id)
            ->getJson('/api/v1/inventory/adjustments')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->actingAs($financeHolding)
            ->withHeader('X-Business-Unit-Id', (string) $unitA->id)
            ->postJson('/api/v1/inventory/adjustments', [
                ...$basePayload,
                'reference' => (string) Str::uuid(),
                'reason' => 'Finance holding hanya lihat saja',
            ])
            ->assertForbidden();

        // Unit B remains completely isolated (0 adjustments)
        $this->actingAs($financeHolding)
            ->withHeader('X-Business-Unit-Id', (string) $unitB->id)
            ->getJson('/api/v1/inventory/adjustments')
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }
}
