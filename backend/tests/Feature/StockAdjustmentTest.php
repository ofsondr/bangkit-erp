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

    public function test_opening_balance_and_adjustments_require_maker_checker_approval_and_update_balances_once_approved(): void
    {
        $this->seed(DemoSeeder::class);

        $unit = DB::table('business_units')->orderBy('id')->firstOrFail();
        $maker = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $unit->id)->firstOrFail();
        $approver = User::where('role', 'APPROVER')->where('business_unit_id', $unit->id)->firstOrFail();
        $owner = User::where('role', 'OWNER')->firstOrFail();
        $item = DB::table('items')->where('is_active', true)->where('item_type', '!=', 'SERVICE')->orderBy('id')->firstOrFail();
        $headers = ['X-Business-Unit-Id' => (string) $unit->id];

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

        $created = $this->actingAs($maker)
            ->postJson('/api/v1/inventory/adjustments', $openingPayload, $headers)
            ->assertCreated()
            ->assertJsonPath('status', 'PENDING_APPROVAL')
            ->assertJsonPath('type', 'OPENING_BALANCE')
            ->assertJsonPath('qty', '120.50')
            ->assertJsonPath('before_balance', '0.00')
            ->assertJsonPath('after_balance', '120.50')
            ->assertJsonPath('reason', 'Saldo awal stok hasil opname awal go-live')
            ->assertJsonPath('created_by', $maker->id)
            ->assertJsonPath('created_by_name', $maker->name);

        $openingId = (int) $created->json('id');
        $this->assertNotEmpty($created->json('created_at'));

        // Pending opening balance must NOT affect live stock balances yet
        $pendingBalances = $this->actingAs($owner)->getJson('/api/v1/inventory/balances', $headers)->assertOk()->json('data');
        $this->assertFalse(collect($pendingBalances)->contains(fn (array $row) => $row['site'] === 'FARM01' && $row['warehouse'] === 'WH_UTAMA'));

        // Idempotent replay with same reference returns 200 without duplicating request
        $this->actingAs($maker)
            ->postJson('/api/v1/inventory/adjustments', $openingPayload, $headers)
            ->assertOk()
            ->assertJsonPath('id', $openingId);

        // Conflicting payload with same reference returns 409
        $this->actingAs($maker)
            ->postJson('/api/v1/inventory/adjustments', [...$openingPayload, 'qty' => '99.00'], $headers)
            ->assertConflict();

        // Maker (ADMIN_UNIT) cannot approve adjustments (403)
        $this->actingAs($maker)
            ->postJson("/api/v1/inventory/adjustments/{$openingId}/transition", ['action' => 'approve'], $headers)
            ->assertForbidden();

        // Approver approves opening balance -> now live balance becomes 120.50
        $this->actingAs($approver)
            ->postJson("/api/v1/inventory/adjustments/{$openingId}/transition", ['action' => 'approve'], $headers)
            ->assertOk()
            ->assertJsonPath('status', 'APPROVED')
            ->assertJsonPath('approved_by', $approver->id)
            ->assertJsonPath('before_balance', '0.00')
            ->assertJsonPath('after_balance', '120.50');

        // Re-approving an already approved adjustment returns 409
        $this->actingAs($owner)
            ->postJson("/api/v1/inventory/adjustments/{$openingId}/transition", ['action' => 'approve'], $headers)
            ->assertConflict();

        // Owner submits ADJUSTMENT_IN; self-approval is rejected (422), approver approves
        $inRes = $this->actingAs($owner)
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
            ], $headers)
            ->assertCreated()
            ->assertJsonPath('status', 'PENDING_APPROVAL');

        $inId = (int) $inRes->json('id');

        $this->actingAs($owner)
            ->postJson("/api/v1/inventory/adjustments/{$inId}/transition", ['action' => 'approve'], $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['action']);

        $this->actingAs($approver)
            ->postJson("/api/v1/inventory/adjustments/{$inId}/transition", ['action' => 'approve'], $headers)
            ->assertOk()
            ->assertJsonPath('status', 'APPROVED')
            ->assertJsonPath('qty', '30.25')
            ->assertJsonPath('before_balance', '120.50')
            ->assertJsonPath('after_balance', '150.75');

        // ADJUSTMENT_OUT submitted & approved subtracts stock
        $outRes = $this->actingAs($maker)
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
            ], $headers)
            ->assertCreated();

        $outId = (int) $outRes->json('id');

        $this->actingAs($approver)
            ->postJson("/api/v1/inventory/adjustments/{$outId}/transition", ['action' => 'approve'], $headers)
            ->assertOk()
            ->assertJsonPath('qty', '-20.75')
            ->assertJsonPath('before_balance', '150.75')
            ->assertJsonPath('after_balance', '130.00');

        // Rejected adjustment requires reason and never affects stock
        $rejectedId = $this->actingAs($maker)
            ->postJson('/api/v1/inventory/adjustments', [
                'reference' => (string) Str::uuid(),
                'type' => 'ADJUSTMENT_IN',
                'site' => 'FARM01',
                'warehouse' => 'WH_UTAMA',
                'item_id' => $item->id,
                'uom' => $item->default_uom,
                'qty' => '99.00',
                'date' => '2026-12-30',
                'reason' => 'Pengajuan duplikat opname',
            ], $headers)
            ->assertCreated()
            ->json('id');

        $this->actingAs($approver)
            ->postJson("/api/v1/inventory/adjustments/{$rejectedId}/transition", ['action' => 'reject'], $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason']);

        $this->actingAs($approver)
            ->postJson("/api/v1/inventory/adjustments/{$rejectedId}/transition", [
                'action' => 'reject',
                'reason' => 'Jumlah tidak sesuai berita acara opname.',
            ], $headers)
            ->assertOk()
            ->assertJsonPath('status', 'REJECTED')
            ->assertJsonPath('rejected_by', $approver->id);

        // Over-deduction is rejected with 422
        $this->actingAs($maker)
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
            ], $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['qty']);

        // Balance reflects net 130.00 (rejected +99 is excluded)
        $balanceRes = $this->actingAs($owner)
            ->getJson('/api/v1/inventory/balances', $headers)
            ->assertOk();

        $matchingBalance = collect($balanceRes->json('data'))->first(fn (array $row) => $row['site'] === 'FARM01'
            && $row['warehouse'] === 'WH_UTAMA'
            && (int) $row['item_id'] === (int) $item->id
            && $row['uom'] === $item->default_uom
        );
        $this->assertNotNull($matchingBalance);
        $this->assertEquals(130.0, (float) $matchingBalance['balance']);
        $this->assertSame('0.00', $matchingBalance['reserved_qty']);
        $this->assertSame('130.00', $matchingBalance['available_qty']);

        // Movements include only the 3 approved adjustments (not rejected)
        $movementsRes = $this->actingAs($owner)
            ->getJson('/api/v1/inventory/movements', $headers)
            ->assertOk();

        $movements = collect($movementsRes->json('data'));
        $this->assertTrue($movements->contains(fn (array $m) => $m['kind'] === 'OPENING_BALANCE'
            && (int) $m['document_id'] === $openingId
            && $m['reason'] === 'Saldo awal stok hasil opname awal go-live'
            && $m['created_by_name'] === $maker->name
        ));
        $this->assertTrue($movements->contains(fn (array $m) => $m['kind'] === 'ADJUSTMENT_IN'
            && (int) $m['document_id'] === $inId
        ));
        $this->assertTrue($movements->contains(fn (array $m) => $m['kind'] === 'ADJUSTMENT_OUT'
            && (int) $m['document_id'] === $outId
            && (float) $m['qty'] === -20.75
        ));
        $this->assertFalse($movements->contains(fn (array $m) => (int) $m['document_id'] === (int) $rejectedId));

        // Adjustments list endpoint returns history and summary (only APPROVED counted in totals)
        $listRes = $this->actingAs($owner)
            ->getJson('/api/v1/inventory/adjustments', $headers)
            ->assertOk()
            ->assertJsonPath('summary.total_count', 4)
            ->assertJsonPath('summary.approved_count', 3)
            ->assertJsonPath('summary.rejected_count', 1)
            ->assertJsonPath('summary.pending_count', 0)
            ->assertJsonPath('summary.opening_balance_count', 1)
            ->assertJsonPath('summary.adjustment_in_count', 2)
            ->assertJsonPath('summary.adjustment_out_count', 1)
            ->assertJsonPath('summary.total_in_qty', '150.75')
            ->assertJsonPath('summary.total_out_qty', '20.75');
        $this->assertCount(4, $listRes->json('data'));

        // Audit logs recorded for submissions and decisions
        $auditCount = DB::table('audit_logs')
            ->where('business_unit_id', $unit->id)
            ->where('auditable_type', 'StockAdjustment')
            ->count();
        $this->assertSame(8, $auditCount);

        // Analytics includes approved adjustment kinds cleanly
        $analyticsRes = $this->actingAs($owner)
            ->getJson('/api/v1/inventory/analytics?days=90', $headers)
            ->assertOk();
        $kinds = collect($analyticsRes->json('movement_by_kind'))->pluck('kind')->all();
        $this->assertContains('OPENING_BALANCE', $kinds);
        $this->assertContains('ADJUSTMENT_IN', $kinds);
        $this->assertContains('ADJUSTMENT_OUT', $kinds);

        DB::table('stock_adjustments')->where('id', $openingId)->update(['uom' => 'PALLET']);
        $summary = $this->actingAs($owner)->getJson('/api/v1/inventory/adjustments', $headers)->assertOk()->json('summary');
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
        $item = DB::table('items')->where('is_active', true)->where('item_type', '!=', 'SERVICE')->orderBy('id')->firstOrFail();

        $adminUnitA = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $unitA->id)->firstOrFail();
        $approverB = User::where('role', 'APPROVER')->where('business_unit_id', $unitB->id)->firstOrFail();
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

        // ADMIN_UNIT can record adjustment for own PT (pending approval)
        $adjId = $this->actingAs($adminUnitA)
            ->withHeader('X-Business-Unit-Id', (string) $unitA->id)
            ->postJson('/api/v1/inventory/adjustments', [...$basePayload, 'reason' => 'Saldo awal gudang unit A'])
            ->assertCreated()
            ->assertJsonPath('status', 'PENDING_APPROVAL')
            ->json('id');

        // FINANCE_HOLDING and Approver from another PT cannot approve Unit A's adjustment
        $this->actingAs($financeHolding)
            ->withHeader('X-Business-Unit-Id', (string) $unitA->id)
            ->postJson("/api/v1/inventory/adjustments/{$adjId}/transition", ['action' => 'approve'])
            ->assertForbidden();

        $this->actingAs($approverB)
            ->withHeader('X-Business-Unit-Id', (string) $unitA->id)
            ->postJson("/api/v1/inventory/adjustments/{$adjId}/transition", ['action' => 'approve'])
            ->assertForbidden();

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
