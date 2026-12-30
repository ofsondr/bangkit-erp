<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\RichDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class RichDemoSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_database_seeder_populates_rich_consistent_demo_data_idempotently(): void
    {
        $this->seed(DatabaseSeeder::class);

        $tables = [
            'business_units',
            'users',
            'vendors',
            'customers',
            'items',
            'payment_terms',
            'purchase_requests',
            'purchase_orders',
            'goods_receipts',
            'vendor_invoices',
            'payments',
            'customer_purchase_orders',
            'customer_po_events',
            'sales_orders',
            'shipments',
            'sales_returns',
            'sales_invoices',
            'payment_receipts',
            'stock_transfers',
            'legacy_purchase_orders',
            'leads',
        ];

        $countsBefore = [];
        foreach ($tables as $table) {
            $countsBefore[$table] = DB::table($table)->count();
        }

        $this->seed(RichDemoSeeder::class);

        foreach ($tables as $table) {
            $this->assertSame($countsBefore[$table], DB::table($table)->count(), "Table {$table} duplicated on replay.");
        }

        $negativeBalances = DB::table('stock_movements')
            ->select('business_unit_id', 'site', 'warehouse', 'item_id', 'uom')
            ->selectRaw('SUM(qty) AS balance')
            ->groupBy('business_unit_id', 'site', 'warehouse', 'item_id', 'uom')
            ->havingRaw('SUM(qty) < 0')
            ->get();
        $this->assertCount(0, $negativeBalances, 'Inventory balances must never be negative.');

        $statuses = DB::table('customer_purchase_orders')->distinct()->pluck('status')->sort()->values()->all();
        $this->assertSame(['DITERIMA', 'DITOLAK', 'TERKONVERSI', 'VALIDASI'], $statuses);

        $owner = User::query()->where('role', 'OWNER')->firstOrFail();
        $bmu = DB::table('business_units')->where('code', 'BMU')->firstOrFail();
        $headers = ['X-Business-Unit-Id' => (string) $bmu->id];

        $aging = $this->actingAs($owner)->getJson('/api/v1/dashboard/ar-aging', $headers)->assertOk()->json('data');
        foreach (['current', 'days_1_30', 'days_31_60', 'over_60'] as $bucket) {
            $this->assertGreaterThan(0, (float) $aging[$bucket], "BMU AR aging bucket {$bucket} should be populated.");
        }

        $currentPeriod = today()->format('Y-m');
        $prevPeriod = today()->subMonthNoOverflow()->format('Y-m');
        foreach ([$currentPeriod, $prevPeriod] as $period) {
            $closing = $this->actingAs($owner)
                ->getJson('/api/v1/closing/report?period='.$period, $headers)
                ->assertOk()
                ->json();

            $this->assertSame(0, $closing['vat']['unclassified_invoices']);
            $this->assertGreaterThan(0, (float) $closing['vat']['output'], "BMU VAT output for {$period} should be > 0.");
            $this->assertGreaterThan(0, (float) $closing['vat']['input_creditable'], "BMU VAT input for {$period} should be > 0.");
            $this->assertNotEmpty($closing['totals'], "BMU closing totals for {$period} should not be empty.");
        }

        $convertibleCpo = DB::table('customer_purchase_orders')
            ->where('business_unit_id', $bmu->id)
            ->where('status', 'VALIDASI')
            ->firstOrFail();
        $this->actingAs($owner)
            ->postJson("/api/v1/customer-purchase-orders/{$convertibleCpo->id}/convert", [], $headers)
            ->assertOk();
    }
}
