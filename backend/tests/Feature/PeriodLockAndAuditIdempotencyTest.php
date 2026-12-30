<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class PeriodLockAndAuditIdempotencyTest extends TestCase
{
    use RefreshDatabase;

    public function test_closed_period_blocks_all_posting_paths_for_that_pt_only_and_guards_tax_invoice_date(): void
    {
        $this->seed(DemoSeeder::class);

        $unitA = DB::table('business_units')->where('code', 'BSSP')->firstOrFail();
        $unitB = DB::table('business_units')->where('code', 'BMU')->firstOrFail();
        $adminA = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $unitA->id)->firstOrFail();
        $approverA = User::where('role', 'APPROVER')->where('business_unit_id', $unitA->id)->firstOrFail();
        $finance = User::where('role', 'FINANCE_HOLDING')->firstOrFail();
        $owner = User::where('role', 'OWNER')->firstOrFail();

        $headersA = ['X-Business-Unit-Id' => (string) $unitA->id];
        $headersB = ['X-Business-Unit-Id' => (string) $unitB->id];

        $closedPeriod = today()->subMonthNoOverflow()->format('Y-m');
        $closedDate = $closedPeriod.'-15';
        $openDate = today()->toDateString();

        $vendor = DB::table('vendors')->where('code', 'EXT-PAKAN')->firstOrFail();
        $term = DB::table('payment_terms')->where('name', 'Net 30')->firstOrFail();
        $feed = DB::table('items')->where('sku', 'FEED-BR1')->firstOrFail();
        $sbb = DB::table('items')->where('sku', 'SBB')->firstOrFail();

        // Prepare an approved PO & received goods in open period so we can test tax_invoice_date in closed period
        $openPoId = $this->actingAs($adminA)->postJson('/api/v1/purchase-orders', [
            'vendor_id' => $vendor->id,
            'payment_term_id' => $term->id,
            'order_date' => $openDate,
            'items' => [['item_id' => $feed->id, 'qty' => '2.00', 'uom' => 'Sak', 'unit_price' => '100.00']],
        ], $headersA)->assertCreated()->json('data.id');
        $this->postJson("/api/v1/purchase-orders/{$openPoId}/transition", ['action' => 'submit'], $headersA)->assertOk();
        $this->actingAs($approverA)->postJson("/api/v1/purchase-orders/{$openPoId}/transition", ['action' => 'approve'], $headersA)->assertOk();
        $poLineId = DB::table('purchase_order_items')->where('purchase_order_id', $openPoId)->value('id');
        $this->actingAs($adminA)->postJson("/api/v1/purchase-orders/{$openPoId}/goods-receipts", [
            'received_date' => $openDate,
            'items' => [['purchase_order_item_id' => $poLineId, 'qty_received' => '2.00']],
        ], $headersA)->assertCreated();

        // Create a customer on Unit A for O2C period lock check
        $customerId = $this->actingAs($adminA)->postJson('/api/v1/customers', ['name' => 'Pelanggan Closing'], $headersA)
            ->assertCreated()->json('data.id');

        // Current month cannot be closed (422)
        $this->actingAs($owner)
            ->postJson('/api/v1/closing/periods', ['period' => today()->format('Y-m')], $headersA)
            ->assertUnprocessable();

        // Non-holding roles cannot close period (403)
        $this->actingAs($adminA)->postJson('/api/v1/closing/periods', ['period' => $closedPeriod], $headersA)->assertForbidden();
        $this->actingAs($approverA)->postJson('/api/v1/closing/periods', ['period' => $closedPeriod], $headersA)->assertForbidden();
        $this->actingAs($finance)->postJson('/api/v1/closing/periods', ['period' => $closedPeriod], $headersA)->assertForbidden();

        // Owner closes past period for Unit A (idempotent replay returns 200)
        $this->actingAs($owner)->postJson('/api/v1/closing/periods', ['period' => $closedPeriod, 'notes' => 'Tutup buku bulanan'], $headersA)->assertCreated();
        $this->actingAs($owner)->postJson('/api/v1/closing/periods', ['period' => $closedPeriod], $headersA)->assertOk();

        // Closing report exposes closure metadata
        $this->actingAs($owner)->getJson("/api/v1/closing/report?period={$closedPeriod}", $headersA)
            ->assertOk()
            ->assertJsonPath('closure.period', $closedPeriod)
            ->assertJsonPath('closure.closed_by', $owner->id);

        // 1. Backdated stock adjustment in closed period -> 422 on Unit A, allowed on Unit B!
        $adjPayload = [
            'reference' => (string) Str::uuid(),
            'type' => 'OPENING_BALANCE',
            'site' => 'MAIN',
            'warehouse' => 'MAIN',
            'item_id' => $feed->id,
            'uom' => 'Sak',
            'qty' => '10.00',
            'date' => $closedDate,
            'reason' => 'Uji periode terkunci',
        ];
        $this->actingAs($adminA)->postJson('/api/v1/inventory/adjustments', $adjPayload, $headersA)
            ->assertUnprocessable()->assertJsonValidationErrors(['period']);
        $this->actingAs($owner)->postJson('/api/v1/inventory/adjustments', $adjPayload, $headersB)
            ->assertCreated();

        // 2. Backdated PO in closed period -> 422
        $this->actingAs($adminA)->postJson('/api/v1/purchase-orders', [
            'vendor_id' => $vendor->id,
            'payment_term_id' => $term->id,
            'order_date' => $closedDate,
            'items' => [['item_id' => $feed->id, 'qty' => '1.00', 'uom' => 'Sak', 'unit_price' => '100.00']],
        ], $headersA)->assertUnprocessable()->assertJsonValidationErrors(['period']);

        // 3. Backdated GR in closed period -> 422
        $this->actingAs($adminA)->postJson("/api/v1/purchase-orders/{$openPoId}/goods-receipts", [
            'received_date' => $closedDate,
            'items' => [['purchase_order_item_id' => $poLineId, 'qty_received' => '1.00']],
        ], $headersA)->assertUnprocessable()->assertJsonValidationErrors(['period']);

        // 4. Open-period vendor invoice with tax_invoice_date in CLOSED period -> 422!
        $this->actingAs($adminA)->postJson("/api/v1/purchase-orders/{$openPoId}/invoices", [
            'invoice_number' => 'INV-LOCK-TAX',
            'invoice_date' => $openDate,
            'tax_invoice_date' => $closedDate,
            'total_amount' => '200.00',
        ], $headersA)->assertUnprocessable()->assertJsonValidationErrors(['period']);

        // 5. Backdated Sales Order in closed period -> 422
        $this->actingAs($adminA)->postJson('/api/v1/sales-orders', [
            'date' => $closedDate,
            'customer_id' => $customerId,
            'items' => [['item_id' => $sbb->id, 'qty' => '1.00', 'uom' => 'Kg', 'unit_price' => '35000.00']],
        ], $headersA)->assertUnprocessable()->assertJsonValidationErrors(['period']);

        // 6. Audit logs endpoint returns unit-scoped audit entries including PERIOD_CLOSED
        $audits = $this->actingAs($owner)
            ->getJson('/api/v1/audit-logs?auditable_type=ClosedPeriod', $headersA)
            ->assertOk()
            ->json('data');
        $this->assertCount(1, $audits);
        $this->assertSame('PERIOD_CLOSED', $audits[0]['action']);
    }

    public function test_idempotency_key_header_replays_identical_requests_and_rejects_mismatched_payloads(): void
    {
        $this->seed(DemoSeeder::class);

        $unit = DB::table('business_units')->where('code', 'BSSP')->firstOrFail();
        $admin = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $unit->id)->firstOrFail();
        $vendor = DB::table('vendors')->where('code', 'EXT-PAKAN')->firstOrFail();
        $term = DB::table('payment_terms')->where('name', 'Net 30')->firstOrFail();
        $feed = DB::table('items')->where('sku', 'FEED-BR1')->firstOrFail();

        $key = (string) Str::uuid();
        $headers = [
            'X-Business-Unit-Id' => (string) $unit->id,
            'Idempotency-Key' => $key,
        ];
        $payload = [
            'vendor_id' => $vendor->id,
            'payment_term_id' => $term->id,
            'order_date' => today()->toDateString(),
            'items' => [['item_id' => $feed->id, 'qty' => '5.00', 'uom' => 'Sak', 'unit_price' => '400000.00']],
        ];

        $first = $this->actingAs($admin)->postJson('/api/v1/purchase-orders', $payload, $headers)
            ->assertCreated();
        $poId = $first->json('data.id');

        // Replaying with the same Idempotency-Key and identical payload returns the same PO without creating a second one
        $replay = $this->actingAs($admin)->postJson('/api/v1/purchase-orders', $payload, $headers)
            ->assertCreated()
            ->assertHeader('X-Idempotent-Replay', 'true');
        $this->assertSame($poId, $replay->json('data.id'));
        $this->assertDatabaseCount('purchase_orders', 1);

        // Reusing the same Idempotency-Key with a different payload returns 409 Conflict
        $differentPayload = $payload;
        $differentPayload['items'][0]['qty'] = '9.00';
        $this->actingAs($admin)->postJson('/api/v1/purchase-orders', $differentPayload, $headers)
            ->assertConflict();
        $this->assertDatabaseCount('purchase_orders', 1);
    }
}
