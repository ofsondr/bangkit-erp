<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class MasterDataCustomerVatInternalTest extends TestCase
{
    use RefreshDatabase;

    private array $units = [];

    private int $internalVendor;

    private int $item;

    private int $term;

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            'BSSP' => ['type' => 'FARM', 'npwp' => '01.111.111.1-111.000', 'default_tax_code' => 'EXEMPT'],
            'GSS' => ['type' => 'RPA', 'npwp' => '02.222.222.2-222.000', 'default_tax_code' => 'STANDARD'],
            'BMU' => ['type' => 'DISTRIBUTION', 'npwp' => '03.333.333.3-333.000', 'default_tax_code' => 'STANDARD'],
        ] as $code => $meta) {
            $this->units[$code] = DB::table('business_units')->insertGetId([
                'code' => $code,
                'name' => 'PT '.$code,
                'type' => $meta['type'],
                'npwp' => $meta['npwp'],
                'is_pkp' => true,
                'default_tax_code' => $meta['default_tax_code'],
                'po_number_format' => $code.'/{year}/{seq}',
                'seq_reset_period' => 'YEARLY',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        $this->internalVendor = DB::table('vendors')->insertGetId([
            'code' => 'INT-GSS',
            'name' => 'PT GSS',
            'npwp' => '02.222.222.2-222.000',
            'is_pkp' => true,
            'default_tax_code' => 'STANDARD',
            'is_internal' => true,
            'linked_business_unit_id' => $this->units['GSS'],
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->item = DB::table('items')->insertGetId([
            'sku' => 'SBB-01',
            'name' => 'Karkas SBB',
            'category' => 'SBB_SBL',
            'tax_code' => 'EXEMPT',
            'default_uom' => 'Kg',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->term = DB::table('payment_terms')->insertGetId([
            'name' => 'Net 14',
            'days' => 14,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function test_customer_master_crud_vat_fields_internal_flag_and_rbac(): void
    {
        $owner = $this->account('OWNER');
        $adminBmu = $this->account('ADMIN_UNIT', 'BMU');
        $adminGss = $this->account('ADMIN_UNIT', 'GSS');
        $approver = $this->account('APPROVER', 'BMU');

        $this->actingAs($approver)->getJson('/api/v1/admin/customers')->assertForbidden();

        // Owner creates external customer with full VAT info
        $extId = $this->actingAs($owner)->postJson('/api/v1/admin/customers', [
            'business_unit_id' => $this->units['BMU'],
            'code' => 'cust-001',
            'name' => 'Restoran Nusantara',
            'npwp' => '04.512.880.1-012.000',
            'is_pkp' => true,
            'default_tax_code' => 'STANDARD',
            'phone' => '021-7209415',
            'address' => 'Jakarta Selatan',
            'is_internal' => false,
        ])->assertCreated()->json('data.id');

        $this->assertDatabaseHas('customers', [
            'id' => $extId,
            'code' => 'CUST-001',
            'is_pkp' => true,
            'default_tax_code' => 'STANDARD',
            'is_internal' => false,
            'is_active' => true,
        ]);

        // Duplicate code within same unit is rejected
        $this->actingAs($owner)->postJson('/api/v1/admin/customers', [
            'business_unit_id' => $this->units['BMU'],
            'code' => 'CUST-001',
            'name' => 'Duplikat Kode',
        ])->assertUnprocessable();

        // Linking PT to itself is rejected
        $this->actingAs($owner)->postJson('/api/v1/admin/customers', [
            'business_unit_id' => $this->units['BMU'],
            'name' => 'Self Link',
            'is_internal' => true,
            'linked_business_unit_id' => $this->units['BMU'],
        ])->assertUnprocessable();

        // Owner creates internal intercompany customer on GSS linked to BMU
        $intId = $this->actingAs($owner)->postJson('/api/v1/admin/customers', [
            'business_unit_id' => $this->units['GSS'],
            'code' => 'INT-BMU',
            'name' => 'PT BMU',
            'npwp' => '03.333.333.3-333.000',
            'is_pkp' => true,
            'default_tax_code' => 'STANDARD',
            'is_internal' => true,
            'linked_business_unit_id' => $this->units['BMU'],
        ])->assertCreated()->json('data.id');

        // ADMIN_UNIT sees only their own unit's customers
        $this->actingAs($adminBmu)->getJson('/api/v1/admin/customers')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $extId)
            ->assertJsonPath('data.0.is_pkp', true)
            ->assertJsonPath('data.0.default_tax_code', 'STANDARD');

        // ADMIN_UNIT cannot create internal customer or edit another unit's customer
        $this->actingAs($adminBmu)->postJson('/api/v1/admin/customers', [
            'name' => 'Unauthorized Internal',
            'is_internal' => true,
            'linked_business_unit_id' => $this->units['BSSP'],
        ])->assertForbidden();

        $this->actingAs($adminGss)->putJson("/api/v1/admin/customers/{$intId}", [
            'name' => 'Tampered Internal',
        ])->assertForbidden();

        $this->actingAs($adminGss)->putJson("/api/v1/admin/customers/{$extId}", [
            'name' => 'Cross Unit Edit',
        ])->assertForbidden();

        // ADMIN_UNIT can update own external customer's VAT info
        $this->actingAs($adminBmu)->putJson("/api/v1/admin/customers/{$extId}", [
            'code' => 'CUST-001',
            'name' => 'Restoran Nusantara Baru',
            'npwp' => '04.512.880.1-012.001',
            'is_pkp' => false,
            'default_tax_code' => 'EXEMPT',
            'is_active' => true,
        ])->assertOk();

        $this->assertDatabaseHas('customers', [
            'id' => $extId,
            'name' => 'Restoran Nusantara Baru',
            'is_pkp' => false,
            'default_tax_code' => 'EXEMPT',
        ]);
    }

    public function test_vendor_internal_checkbox_and_vat_fields_and_unit_sync(): void
    {
        $owner = $this->account('OWNER');
        $admin = $this->account('ADMIN_UNIT', 'BMU');

        // ADMIN_UNIT cannot create internal vendor
        $this->actingAs($admin)->postJson('/api/v1/admin/vendors', [
            'code' => 'INT-HACK',
            'name' => 'Unauthorized Internal Vendor',
            'is_internal' => true,
        ])->assertForbidden();

        // Owner creates new internal vendor with VAT info
        $vendorId = $this->actingAs($owner)->postJson('/api/v1/admin/vendors', [
            'code' => 'INT-BSSP',
            'name' => 'PT BSSP',
            'npwp' => '01.111.111.1-111.000',
            'is_pkp' => true,
            'default_tax_code' => 'EXEMPT',
            'is_internal' => true,
            'linked_business_unit_id' => $this->units['BSSP'],
        ])->assertCreated()->json('data.id');

        $this->actingAs($owner)->getJson('/api/v1/admin/vendors')
            ->assertOk()
            ->assertJsonFragment([
                'id' => $vendorId,
                'is_internal' => true,
                'is_pkp' => true,
                'default_tax_code' => 'EXEMPT',
                'linked_unit_code' => 'BSSP',
            ]);

        // Link an internal customer to GSS as well
        $linkedCustomerId = $this->actingAs($owner)->postJson('/api/v1/admin/customers', [
            'business_unit_id' => $this->units['BMU'],
            'code' => 'INT-GSS',
            'name' => 'PT GSS',
            'is_internal' => true,
            'linked_business_unit_id' => $this->units['GSS'],
        ])->assertCreated()->json('data.id');

        // Updating GSS profile syncs NPWP, PKP, and default_tax_code to linked internal vendor & customer
        $this->actingAs($owner)->postJson("/api/v1/admin/business-units/{$this->units['GSS']}", [
            'name' => 'PT Gemilang Setia Sejahtera',
            'npwp' => '02.999.888.7-415.000',
            'is_pkp' => true,
            'default_tax_code' => 'LUXURY',
            'address' => 'Cikupa Mas',
            'po_approval_steps' => 2,
            'is_active' => true,
        ])->assertOk();

        $this->assertDatabaseHas('vendors', [
            'id' => $this->internalVendor,
            'name' => 'PT Gemilang Setia Sejahtera',
            'npwp' => '02.999.888.7-415.000',
            'is_pkp' => true,
            'default_tax_code' => 'LUXURY',
        ]);

        $this->assertDatabaseHas('customers', [
            'id' => $linkedCustomerId,
            'name' => 'PT Gemilang Setia Sejahtera',
            'npwp' => '02.999.888.7-415.000',
            'is_pkp' => true,
            'default_tax_code' => 'LUXURY',
        ]);

        // Procurement master-data includes vendor VAT fields
        $this->actingAs($admin)->getJson('/api/v1/master-data', ['X-Business-Unit-Id' => (string) $this->units['BMU']])
            ->assertOk()
            ->assertJsonFragment([
                'id' => $this->internalVendor,
                'npwp' => '02.999.888.7-415.000',
                'default_tax_code' => 'LUXURY',
            ]);
    }

    public function test_user_internal_flag_and_o2c_customer_internal_protection(): void
    {
        $owner = $this->account('OWNER');
        $adminBmu = $this->account('ADMIN_UNIT', 'BMU');
        $bmuHeaders = ['X-Business-Unit-Id' => (string) $this->units['BMU']];

        // Create external auditor account (is_internal = false)
        $extUserId = $this->actingAs($owner)->postJson('/api/v1/admin/users', [
            'name' => 'Auditor Eksternal',
            'email' => 'auditor@external.example',
            'password' => 'SecretPass123!',
            'role' => 'FINANCE_HOLDING',
            'is_internal' => false,
        ])->assertCreated()->json('data.id');

        $this->actingAs($owner)->getJson('/api/v1/admin/users')
            ->assertOk()
            ->assertJsonFragment(['id' => $extUserId, 'is_internal' => false]);

        $this->actingAs($owner)->putJson("/api/v1/admin/users/{$extUserId}", [
            'name' => 'Auditor Internal',
            'email' => 'auditor@external.example',
            'role' => 'FINANCE_HOLDING',
            'is_internal' => true,
            'is_active' => true,
        ])->assertOk();

        $this->assertDatabaseHas('users', ['id' => $extUserId, 'is_internal' => true]);

        // O2C POST /customers rejects is_internal=true for ADMIN_UNIT
        $this->actingAs($adminBmu)->postJson('/api/v1/customers', [
            'name' => 'Unauthorized O2C Internal',
            'is_internal' => true,
        ], $bmuHeaders)->assertForbidden();

        // Owner creates internal customer via O2C endpoint; manual SO must reject it
        $intCustId = $this->actingAs($owner)->postJson('/api/v1/customers', [
            'code' => 'INT-BSSP',
            'name' => 'PT BSSP Internal',
            'npwp' => '01.111.111.1-111.000',
            'is_pkp' => true,
            'default_tax_code' => 'EXEMPT',
            'is_internal' => true,
            'linked_business_unit_id' => $this->units['BSSP'],
        ], $bmuHeaders)->assertCreated()->json('data.id');

        $this->actingAs($adminBmu)->postJson('/api/v1/sales-orders', [
            'date' => '2026-12-29',
            'customer_id' => $intCustId,
            'items' => [['item_id' => $this->item, 'qty' => 2, 'uom' => 'Kg', 'unit_price' => 30000]],
        ], $bmuHeaders)->assertNotFound();
    }

    private function account(string $role, ?string $unit = null): User
    {
        $user = User::factory()->create();
        $user->forceFill([
            'is_active' => true,
            'is_internal' => true,
            'role' => $role,
            'business_unit_id' => $unit === null ? null : $this->units[$unit],
        ])->save();

        return $user;
    }
}
