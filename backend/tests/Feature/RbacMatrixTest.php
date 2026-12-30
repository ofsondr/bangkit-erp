<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class RbacMatrixTest extends TestCase
{
    use RefreshDatabase;

    public function test_role_x_pt_x_action_matrix_enforces_boundaries_across_all_modules(): void
    {
        $this->seed(DemoSeeder::class);

        $bssp = DB::table('business_units')->where('code', 'BSSP')->firstOrFail();
        $bmu = DB::table('business_units')->where('code', 'BMU')->firstOrFail();

        $owner = User::where('role', 'OWNER')->firstOrFail();
        $finance = User::where('role', 'FINANCE_HOLDING')->firstOrFail();
        $adminBssp = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $bssp->id)->firstOrFail();
        $approverBssp = User::where('role', 'APPROVER')->where('business_unit_id', $bssp->id)->firstOrFail();
        $adminBmu = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $bmu->id)->firstOrFail();

        $bsspH = ['X-Business-Unit-Id' => (string) $bssp->id];
        $bmuH = ['X-Business-Unit-Id' => (string) $bmu->id];

        $vendor = DB::table('vendors')->where('code', 'EXT-PAKAN')->firstOrFail();
        $term = DB::table('payment_terms')->where('name', 'Net 30')->firstOrFail();
        $feed = DB::table('items')->where('sku', 'FEED-BR1')->firstOrFail();
        $sbb = DB::table('items')->where('sku', 'SBB')->firstOrFail();

        $poPayload = [
            'vendor_id' => $vendor->id,
            'payment_term_id' => $term->id,
            'order_date' => today()->toDateString(),
            'items' => [['item_id' => $feed->id, 'qty' => '2.00', 'uom' => 'Sak', 'unit_price' => '100.00']],
        ];

        // 1. Cross-PT isolation for unit-scoped roles (ADMIN_UNIT & APPROVER)
        $this->actingAs($adminBssp)->getJson('/api/v1/purchase-orders', $bmuH)->assertForbidden();
        $this->actingAs($adminBssp)->getJson('/api/v1/sales-orders', $bmuH)->assertForbidden();
        $this->actingAs($adminBssp)->getJson('/api/v1/inventory/balances', $bmuH)->assertForbidden();
        $this->actingAs($adminBssp)->getJson('/api/v1/audit-logs', $bmuH)->assertForbidden();
        $this->actingAs($approverBssp)->getJson('/api/v1/purchase-orders', $bmuH)->assertForbidden();

        // 2. APPROVER cannot create PO, receive goods, record invoices, mutate O2C, or post stock adjustments/reservations
        $this->actingAs($approverBssp)->postJson('/api/v1/purchase-orders', $poPayload, $bsspH)->assertForbidden();
        $this->actingAs($approverBssp)->postJson('/api/v1/customers', ['name' => 'No'], $bsspH)->assertForbidden();
        $this->actingAs($approverBssp)->postJson('/api/v1/inventory/adjustments', [
            'reference' => (string) Str::uuid(), 'type' => 'OPENING_BALANCE', 'site' => 'MAIN', 'warehouse' => 'MAIN',
            'item_id' => $feed->id, 'uom' => 'Sak', 'qty' => '1.00', 'reason' => 'Not allowed',
        ], $bsspH)->assertForbidden();
        $this->actingAs($approverBssp)->postJson('/api/v1/inventory/reservations', [
            'reference' => (string) Str::uuid(), 'site' => 'MAIN', 'warehouse' => 'MAIN',
            'item_id' => $feed->id, 'uom' => 'Sak', 'qty' => '1.00',
        ], $bsspH)->assertForbidden();
        $this->actingAs($approverBssp)->getJson('/api/v1/admin/users')->assertForbidden();
        $this->actingAs($approverBssp)->getJson('/api/v1/dashboard/owner')->assertForbidden();
        $this->actingAs($approverBssp)->getJson('/api/v1/dashboard/ap-aging?flow=external')->assertForbidden();

        // 3. FINANCE_HOLDING cannot create PO/GR/SO/Customer/StockAdjustment/Reservation/Transfer or approve PO or close period
        $this->actingAs($finance)->postJson('/api/v1/purchase-orders', $poPayload, $bsspH)->assertForbidden();
        $this->actingAs($finance)->postJson('/api/v1/customers', ['name' => 'No Finance'], $bsspH)->assertForbidden();
        $this->actingAs($finance)->postJson('/api/v1/inventory/adjustments', [
            'reference' => (string) Str::uuid(), 'type' => 'OPENING_BALANCE', 'site' => 'MAIN', 'warehouse' => 'MAIN',
            'item_id' => $feed->id, 'uom' => 'Sak', 'qty' => '1.00', 'reason' => 'Not allowed',
        ], $bsspH)->assertForbidden();
        $this->actingAs($finance)->postJson('/api/v1/inventory/reservations', [
            'reference' => (string) Str::uuid(), 'site' => 'MAIN', 'warehouse' => 'MAIN',
            'item_id' => $feed->id, 'uom' => 'Sak', 'qty' => '1.00',
        ], $bsspH)->assertForbidden();
        $this->actingAs($finance)->getJson('/api/v1/dashboard/owner')->assertForbidden();
        $this->actingAs($finance)->getJson('/api/v1/admin/users')->assertForbidden();

        // FINANCE_HOLDING CAN view across PTs and record AP/AR invoices & payments
        $this->actingAs($finance)->getJson('/api/v1/purchase-orders', $bsspH)->assertOk();
        $this->actingAs($finance)->getJson('/api/v1/purchase-orders', $bmuH)->assertOk();
        $this->actingAs($finance)->getJson('/api/v1/dashboard/ap-aging?flow=external')->assertOk();

        // 4. ADMIN_UNIT creates & submits PO on own PT, cannot approve own PO, APPROVER approves, FINANCE_HOLDING records invoice
        $poId = $this->actingAs($adminBssp)->postJson('/api/v1/purchase-orders', $poPayload, $bsspH)->assertCreated()->json('data.id');
        $this->actingAs($adminBssp)->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'submit'], $bsspH)->assertOk();
        $this->actingAs($adminBssp)->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'approve'], $bsspH)->assertForbidden();
        $this->actingAs($finance)->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'approve'], $bsspH)->assertForbidden();
        $this->actingAs($approverBssp)->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'approve'], $bsspH)->assertOk();

        $lineId = DB::table('purchase_order_items')->where('purchase_order_id', $poId)->value('id');
        $this->actingAs($finance)->postJson("/api/v1/purchase-orders/{$poId}/goods-receipts", [
            'received_date' => today()->toDateString(),
            'items' => [['purchase_order_item_id' => $lineId, 'qty_received' => '2.00']],
        ], $bsspH)->assertForbidden();

        $this->actingAs($adminBssp)->postJson("/api/v1/purchase-orders/{$poId}/goods-receipts", [
            'received_date' => today()->toDateString(),
            'items' => [['purchase_order_item_id' => $lineId, 'qty_received' => '2.00']],
        ], $bsspH)->assertCreated();

        $this->actingAs($approverBssp)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-NO-APP',
            'invoice_date' => today()->toDateString(),
            'total_amount' => '200.00',
        ], $bsspH)->assertForbidden();

        $this->actingAs($finance)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-FIN-OK',
            'invoice_date' => today()->toDateString(),
            'total_amount' => '200.00',
        ], $bsspH)->assertCreated();

        // 5. ADMIN_UNIT cannot do cross-unit stock transfer
        $this->actingAs($adminBssp)->postJson('/api/v1/inventory/transfers', [
            'reference' => (string) Str::uuid(),
            'from_site' => 'MAIN',
            'from_warehouse' => 'MAIN',
            'to_site' => 'MAIN',
            'to_warehouse' => 'MAIN',
            'destination_unit_id' => $bmu->id,
            'item_id' => $feed->id,
            'uom' => 'Sak',
            'qty' => '1.00',
        ], $bsspH)->assertForbidden();

        // 6. OWNER can view Owner Dashboard, users, and cross-unit data
        $this->actingAs($owner)->getJson('/api/v1/dashboard/owner')->assertOk();
        $this->actingAs($owner)->getJson('/api/v1/admin/users')->assertOk();
        $this->actingAs($adminBmu)->getJson('/api/v1/dashboard/owner')->assertForbidden();
        $this->actingAs($adminBmu)->getJson('/api/v1/audit-logs', $bmuH)->assertOk();
    }
}
