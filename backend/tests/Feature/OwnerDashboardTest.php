<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RichDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class OwnerDashboardTest extends TestCase
{
    use RefreshDatabase;

    public function test_owner_dashboard_enforces_owner_and_superadmin_rbac(): void
    {
        $this->seed(RichDemoSeeder::class);

        $owner = User::where('role', 'OWNER')->firstOrFail();
        $superadmin = User::where('role', 'SUPERADMIN')->firstOrFail();
        $finance = User::where('role', 'FINANCE_HOLDING')->firstOrFail();
        $adminUnit = User::where('role', 'ADMIN_UNIT')->firstOrFail();
        $approver = User::where('role', 'APPROVER')->firstOrFail();

        $this->getJson('/api/v1/dashboard/owner')->assertUnauthorized();
        $this->actingAs($finance)->getJson('/api/v1/dashboard/owner')->assertForbidden();
        $this->actingAs($adminUnit)->getJson('/api/v1/dashboard/owner')->assertForbidden();
        $this->actingAs($approver)->getJson('/api/v1/dashboard/owner')->assertForbidden();

        $this->actingAs($owner)->getJson('/api/v1/dashboard/owner')->assertOk();
        $this->actingAs($superadmin)->getJson('/api/v1/dashboard/owner')->assertOk();
    }

    public function test_owner_dashboard_aggregates_cross_pt_ar_ap_stock_closing_and_vat(): void
    {
        $this->seed(RichDemoSeeder::class);
        $owner = User::where('role', 'OWNER')->firstOrFail();

        $response = $this->actingAs($owner)
            ->getJson('/api/v1/dashboard/owner?period=2026-12')
            ->assertOk();

        $data = $response->json();

        $this->assertSame('2026-12', $data['period']);
        $this->assertSame(4, $data['kpis']['active_units']);
        $this->assertCount(4, $data['units']);
        $this->assertGreaterThan(0, (float) $data['kpis']['ar_open_total']);
        $this->assertGreaterThan(0, (float) $data['kpis']['ap_external_open_total']);
        $this->assertGreaterThan(0, (float) $data['kpis']['stock_estimated_value']);
        $this->assertGreaterThan(0, $data['kpis']['stock_active_skus']);
        $this->assertGreaterThan(0, (float) $data['kpis']['closing_sales_gross']);
        $this->assertGreaterThan(0, (float) $data['kpis']['closing_purchases_gross']);
        $this->assertGreaterThan(0, (float) $data['kpis']['vat_output']);
        $this->assertGreaterThan(0, (float) $data['kpis']['vat_input_creditable']);
        $this->assertNotEmpty($data['monthly_trend']);
        $this->assertNotEmpty($data['stock']['by_category']);
        $this->assertNotEmpty($data['stock']['top_value_items']);

        // An unrelated price per pallet cannot change the valuation of existing stock.
        $line = (array) DB::table('purchase_order_items')->firstOrFail();
        unset($line['id']);
        $line['uom'] = 'TEST-PALLET';
        $line['unit_price'] = '999999.00';
        DB::table('purchase_order_items')->insert($line);
        $this->getJson('/api/v1/dashboard/owner?period=2026-12')
            ->assertOk()
            ->assertJsonPath('kpis.stock_estimated_value', $data['kpis']['stock_estimated_value']);

        // Sum of unit AR open must equal KPI AR open total
        $sumUnitAr = array_reduce(
            $data['units'],
            fn (string $carry, array $u): string => bcadd($carry, $u['ar_open'], 2),
            '0.00'
        );
        $this->assertSame($data['kpis']['ar_open_total'], $sumUnitAr);

        // Sum of AR aging buckets must equal KPI AR open total
        $sumArBuckets = array_reduce(
            array_values($data['aging']['ar']),
            fn (string $carry, string $val): string => bcadd($carry, $val, 2),
            '0.00'
        );
        $this->assertSame($data['kpis']['ar_open_total'], $sumArBuckets);

        // Sum of unit VAT net must equal KPI VAT net
        $sumVatNet = array_reduce(
            $data['units'],
            fn (string $carry, array $u): string => bcadd($carry, $u['vat_net'], 2),
            '0.00'
        );
        $this->assertSame($data['kpis']['vat_net'], $sumVatNet);

        // Period validation rejects invalid format
        $this->actingAs($owner)
            ->getJson('/api/v1/dashboard/owner?period=invalid')
            ->assertUnprocessable();
    }
}
