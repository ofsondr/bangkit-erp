<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class Phase15Test extends TestCase
{
    use RefreshDatabase;

    private array $units;

    private int $vendor;

    private int $internalVendor;

    private int $item;

    private int $net30;

    private int $cashTerm;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['BSSP' => 'FARM', 'GSS' => 'RPA', 'BMU' => 'DISTRIBUTION'] as $code => $type) {
            $this->units[$code] = DB::table('business_units')->insertGetId([
                'code' => $code,
                'name' => 'PT '.$code,
                'type' => $type,
                'po_number_format' => $code.'/{year}/{seq}',
                'seq_reset_period' => 'YEARLY',
            ]);
        }

        $this->vendor = DB::table('vendors')->insertGetId(['code' => 'EXT-1', 'name' => 'Vendor Eksternal']);
        $this->internalVendor = DB::table('vendors')->insertGetId([
            'code' => 'INT-GSS',
            'name' => 'PT GSS',
            'is_internal' => true,
            'linked_business_unit_id' => $this->units['GSS'],
        ]);
        $this->item = DB::table('items')->insertGetId([
            'sku' => 'FEED-1',
            'name' => 'Pakan Broiler',
            'category' => 'FEED',
            'default_uom' => 'Sak',
        ]);
        $this->net30 = DB::table('payment_terms')->insertGetId(['name' => 'Net 30', 'days' => 30]);
        $this->cashTerm = DB::table('payment_terms')->insertGetId(['name' => 'Cash', 'days' => 0]);
    }

    public function test_master_data_and_user_management_enforce_rbac_and_internal_vendor_protection(): void
    {
        $owner = $this->account('OWNER');
        $admin = $this->account('ADMIN_UNIT', 'BSSP');
        $approver = $this->account('APPROVER', 'BSSP');

        $this->actingAs($approver)->getJson('/api/v1/admin/vendors')->assertForbidden();
        $this->actingAs($admin)->postJson('/api/v1/admin/vendors', [
            'code' => 'EXT-NEW',
            'name' => 'PT Pakan Baru',
        ])->assertCreated();

        $this->actingAs($admin)->putJson("/api/v1/admin/vendors/{$this->internalVendor}", [
            'code' => 'INT-GSS',
            'name' => 'Hacked',
            'is_active' => false,
        ])->assertForbidden();

        $this->actingAs($admin)->getJson('/api/v1/admin/users')->assertForbidden();

        $newUserId = $this->actingAs($owner)->postJson('/api/v1/admin/users', [
            'name' => 'Staff Baru',
            'email' => 'staff@bangkit.example',
            'password' => 'SecretPass123!',
            'role' => 'ADMIN_UNIT',
            'business_unit_id' => $this->units['BSSP'],
        ])->assertCreated()->json('data.id');

        $this->actingAs($owner)->putJson("/api/v1/admin/users/{$owner->id}", [
            'name' => $owner->name,
            'email' => $owner->email,
            'role' => 'OWNER',
            'is_active' => false,
        ])->assertUnprocessable();

        $this->actingAs($owner)->putJson("/api/v1/admin/users/{$newUserId}", [
            'name' => 'Staff Updated',
            'email' => 'staff@bangkit.example',
            'role' => 'APPROVER',
            'business_unit_id' => $this->units['GSS'],
            'is_active' => true,
        ])->assertOk();

        $this->assertDatabaseHas('users', [
            'id' => $newUserId,
            'role' => 'APPROVER',
            'business_unit_id' => $this->units['GSS'],
        ]);
    }

    public function test_rejection_reason_revision_notifications_and_pending_approvals_workflow(): void
    {
        $owner = $this->account('OWNER');
        $adminBmu = $this->account('ADMIN_UNIT', 'BMU');
        $approverBmu = $this->account('APPROVER', 'BMU');
        $adminGss = $this->account('ADMIN_UNIT', 'GSS');
        $bmu = $this->headers('BMU');

        $poId = $this->actingAs($adminBmu)->postJson('/api/v1/purchase-orders', [
            'vendor_id' => $this->internalVendor,
            'payment_term_id' => $this->net30,
            'order_date' => '2026-12-20',
            'items' => [['item_id' => $this->item, 'qty' => '10.00', 'uom' => 'Sak', 'unit_price' => '100.00']],
        ], $bmu)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'submit'], $bmu)->assertOk();

        $this->actingAs($approverBmu)->getJson('/api/v1/dashboard/pending-approvals')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $poId);

        $this->actingAs($approverBmu)->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('unread_count', 1);

        $this->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'reject'], $bmu)->assertUnprocessable();

        $this->postJson("/api/v1/purchase-orders/{$poId}/transition", [
            'action' => 'reject',
            'reason' => 'Harga satuan belum sesuai kontrak terbaru.',
        ], $bmu)->assertOk();

        $this->assertDatabaseHas('purchase_orders', [
            'id' => $poId,
            'status' => 'REJECTED',
            'rejection_reason' => 'Harga satuan belum sesuai kontrak terbaru.',
        ]);

        $this->actingAs($adminBmu)->putJson("/api/v1/purchase-orders/{$poId}", [
            'vendor_id' => $this->internalVendor,
            'payment_term_id' => $this->net30,
            'order_date' => '2026-12-20',
            'resubmit' => true,
            'items' => [['item_id' => $this->item, 'qty' => '12.00', 'uom' => 'Sak', 'unit_price' => '95.00']],
        ], $bmu)->assertOk();

        $this->assertDatabaseHas('purchase_orders', [
            'id' => $poId,
            'status' => 'PENDING_APPROVAL',
            'rejection_reason' => null,
            'total_amount' => '1140.00',
        ]);

        $this->actingAs($owner)->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'approve'], $bmu)->assertOk();

        $this->actingAs($adminGss)->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('unread_count', 1)
            ->assertJsonPath('data.0.type', 'INTERCOMPANY_PO');

        $this->actingAs($adminGss)->postJson('/api/v1/notifications/read-all')->assertOk();
        $this->actingAs($adminGss)->getJson('/api/v1/notifications')->assertOk()->assertJsonPath('unread_count', 0);
    }

    public function test_advance_payment_and_cash_term_allow_pre_receipt_settlement(): void
    {
        $admin = $this->account('ADMIN_UNIT', 'BSSP');
        $approver = $this->account('APPROVER', 'BSSP');
        $bssp = $this->headers('BSSP');

        $poId = $this->actingAs($admin)->postJson('/api/v1/purchase-orders', [
            'vendor_id' => $this->vendor,
            'payment_term_id' => $this->net30,
            'order_date' => '2026-12-20',
            'items' => [['item_id' => $this->item, 'qty' => '5.00', 'uom' => 'Sak', 'unit_price' => '200.00']],
        ], $bssp)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'submit'], $bssp)->assertOk();
        $this->actingAs($approver)->postJson("/api/v1/purchase-orders/{$poId}/transition", ['action' => 'approve'], $bssp)->assertOk();

        $invoiceId = $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$poId}/invoices", [
            'invoice_number' => 'INV-DP-1',
            'invoice_date' => '2026-12-20',
            'total_amount' => '1000.00',
        ], $bssp)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/invoices/{$invoiceId}/payments", [
            'payment_date' => '2026-12-20',
            'payment_method' => 'TRANSFER',
            'amount' => '300.00',
        ], $bssp)->assertUnprocessable();

        $this->postJson("/api/v1/invoices/{$invoiceId}/payments", [
            'payment_date' => '2026-12-20',
            'payment_method' => 'TRANSFER',
            'amount' => '300.00',
            'is_advance' => true,
        ], $bssp)->assertCreated();

        $this->assertDatabaseHas('payments', ['vendor_invoice_id' => $invoiceId, 'is_advance' => true]);
        $this->assertDatabaseHas('audit_logs', ['auditable_id' => $poId, 'action' => 'ADVANCE_PAYMENT']);

        $cashPoId = $this->actingAs($admin)->postJson('/api/v1/purchase-orders', [
            'vendor_id' => $this->vendor,
            'payment_term_id' => $this->cashTerm,
            'order_date' => '2026-12-20',
            'items' => [['item_id' => $this->item, 'qty' => '2.00', 'uom' => 'Sak', 'unit_price' => '100.00']],
        ], $bssp)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/purchase-orders/{$cashPoId}/transition", ['action' => 'submit'], $bssp)->assertOk();
        $this->actingAs($approver)->postJson("/api/v1/purchase-orders/{$cashPoId}/transition", ['action' => 'approve'], $bssp)->assertOk();
        $cashInvoiceId = $this->actingAs($admin)->postJson("/api/v1/purchase-orders/{$cashPoId}/invoices", [
            'invoice_number' => 'INV-CASH-1',
            'invoice_date' => '2026-12-20',
            'total_amount' => '200.00',
        ], $bssp)->assertCreated()->json('data.id');

        $this->postJson("/api/v1/invoices/{$cashInvoiceId}/payments", [
            'payment_date' => '2026-12-20',
            'payment_method' => 'CASH',
            'amount' => '200.00',
        ], $bssp)->assertCreated();
    }

    public function test_exports_summary_charts_and_legacy_csv_import_work(): void
    {
        $owner = $this->account('OWNER');
        $bssp = $this->headers('BSSP');

        $this->actingAs($owner)->get('/api/v1/dashboard/ap-aging/export?flow=external')->assertOk();
        $this->actingAs($owner)->get('/api/v1/purchase-orders/export', $bssp)->assertOk();
        $this->actingAs($owner)->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonCount(3, 'spend_by_unit');
        $this->actingAs($owner)->get('/api/v1/legacy-purchase-orders/template')->assertOk();

        $csv = "business_unit_name,legacy_po_number,vendor_name,po_date,total_amount,status_note\n"
            ."PT Bangkit Setia Sentosa Primatama,MAC-IMPORT-001,PT Sumber Pakan,2026-09-10,50000000.00,Closed\n";
        $file = UploadedFile::fake()->createWithContent('legacy.csv', $csv);

        $this->actingAs($owner)->post('/api/v1/legacy-purchase-orders/import', ['file' => $file])
            ->assertCreated()
            ->assertJsonPath('data.imported', 1)
            ->assertJsonPath('data.skipped', 0);

        $file2 = UploadedFile::fake()->createWithContent('legacy.csv', $csv);
        $this->actingAs($owner)->post('/api/v1/legacy-purchase-orders/import', ['file' => $file2])
            ->assertCreated()
            ->assertJsonPath('data.imported', 0)
            ->assertJsonPath('data.skipped', 1);
    }

    public function test_transaction_permissions_by_role_unit_and_action(): void
    {
        $actions = [
            'purchase-orders' => ['ADMIN_UNIT'],
            'purchase-orders/1/invoices' => ['ADMIN_UNIT', 'FINANCE_HOLDING'],
            'sales-orders/1/shipments' => ['ADMIN_UNIT'],
            'shipments/1/returns' => ['ADMIN_UNIT'],
            'sales-invoices/1/receipts' => ['ADMIN_UNIT', 'FINANCE_HOLDING'],
            'inventory/transfers' => ['ADMIN_UNIT'],
            'closing/periods' => [],
        ];
        foreach (['OWNER', 'SUPERADMIN', 'ADMIN', 'FINANCE_HOLDING', 'ADMIN_UNIT', 'APPROVER'] as $role) {
            $holding = in_array($role, ['OWNER', 'SUPERADMIN', 'ADMIN', 'FINANCE_HOLDING'], true);
            $full = $holding && $role !== 'FINANCE_HOLDING';
            $this->actingAs($this->account($role, $holding ? null : 'BSSP'));
            foreach (['BSSP', 'GSS'] as $unit) {
                $inScope = $holding || $unit === 'BSSP';
                foreach ($actions as $path => $permitted) {
                    $allowed = $inScope && ($full || in_array($role, $permitted, true));
                    // Empty payload reaches validation only after authorization succeeds.
                    $this->postJson('/api/v1/'.$path, [], $this->headers($unit))
                        ->assertStatus($allowed ? 422 : 403);
                }
                $approve = $inScope && ($full || $role === 'APPROVER');
                $this->postJson('/api/v1/purchase-orders/999999/transition', ['action' => 'approve'], $this->headers($unit))
                    ->assertStatus($approve ? 404 : 403);
            }
        }
    }

    private function account(string $role, ?string $unit = null): User
    {
        $user = User::factory()->create();
        $user->forceFill([
            'is_active' => true,
            'role' => $role,
            'business_unit_id' => $unit === null ? null : $this->units[$unit],
        ])->save();

        return $user;
    }

    private function headers(string $unit): array
    {
        return ['X-Business-Unit-Id' => (string) $this->units[$unit]];
    }
}
