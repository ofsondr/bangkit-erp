<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DemoSeeder;
use Database\Seeders\InventoryDemoSeeder;
use Database\Seeders\RichDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class InventoryClosingTest extends TestCase
{
    use RefreshDatabase;

    public function test_period_close_blocks_backdated_stock_for_only_the_selected_unit(): void
    {
        $this->seed(DemoSeeder::class);
        $admin = User::where('role', 'ADMIN_UNIT')->firstOrFail();
        $owner = User::where('role', 'OWNER')->firstOrFail();
        $headers = ['X-Business-Unit-Id' => $admin->business_unit_id];
        $period = today()->subMonthNoOverflow()->format('Y-m');
        $this->actingAs($admin)->postJson('/api/v1/closing/periods', ['period' => $period], $headers)->assertForbidden();
        $this->actingAs($owner)->postJson('/api/v1/closing/periods', ['period' => $period], $headers)->assertCreated();
        $this->postJson('/api/v1/closing/periods', ['period' => $period], $headers)->assertOk();
        $item = DB::table('items')->where('item_type', '!=', 'SERVICE')->firstOrFail();
        $payload = ['type' => 'OPENING_BALANCE', 'site' => 'TEST', 'warehouse' => 'MAIN', 'item_id' => $item->id,
            'qty' => '1.00', 'uom' => $item->default_uom, 'reference' => fake()->uuid(), 'date' => $period.'-01', 'reason' => 'Test closing'];
        $this->postJson('/api/v1/inventory/adjustments', $payload, $headers)->assertUnprocessable()->assertJsonValidationErrors('period');
        $other = DB::table('business_units')->where('id', '!=', $admin->business_unit_id)->value('id');
        $this->postJson('/api/v1/inventory/adjustments', $payload, ['X-Business-Unit-Id' => $other])->assertCreated();
    }

    public function test_seeded_stock_transfer_is_atomic_scoped_and_replayable(): void
    {
        $this->seed(DemoSeeder::class);
        $this->seed(InventoryDemoSeeder::class);
        $this->seed(InventoryDemoSeeder::class);
        $seed = DB::table('stock_transfers')->sole();
        $owner = User::where('role', 'OWNER')->firstOrFail();
        $other = DB::table('business_units')->where('id', '!=', $seed->business_unit_id)->firstOrFail()->id;
        $this->actingAs($owner)->withHeader('X-Business-Unit-Id', $seed->business_unit_id);
        $payload = ['from_site' => 'DEMO', 'from_warehouse' => 'WH01', 'to_site' => 'OTHER', 'to_warehouse' => 'WH02', 'destination_unit_id' => $other,
            'item_id' => $seed->item_id, 'uom' => $seed->uom, 'qty' => 1, 'reference' => fake()->uuid()];
        $url = '/api/v1/inventory/transfers';
        $this->postJson($url, $payload)->assertCreated();
        $this->postJson($url, $payload)->assertOk();
        $this->postJson($url, [...$payload, 'reference' => fake()->uuid()])->assertUnprocessable();
        $this->withHeader('X-Business-Unit-Id', $other)->getJson('/api/v1/inventory/balances')->assertOk()->assertJsonFragment(['site' => 'OTHER', 'warehouse' => 'WH02']);
        $this->getJson('/api/v1/inventory/movements')->assertOk()->assertJsonMissing(['kind' => 'TRANSFER_OUT']);
        $invoice = DB::table('sales_invoices')->firstOrFail();
        $this->withHeader('X-Business-Unit-Id', $invoice->business_unit_id)->getJson('/api/v1/closing/report?period='.substr($invoice->date, 0, 7))->assertOk()->assertJsonFragment(['kind' => 'AR_INVOICE']);
        $this->actingAs(User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $seed->business_unit_id)->firstOrFail())->withHeader('X-Business-Unit-Id', $other)->getJson('/api/v1/inventory/balances')->assertForbidden();
    }

    public function test_closing_report_normalizes_vat_decimals_and_handles_empty_or_creditable_periods(): void
    {
        $this->seed(DemoSeeder::class);
        $this->seed(InventoryDemoSeeder::class);
        $owner = User::where('role', 'OWNER')->firstOrFail();
        $unitId = (int) DB::table('business_units')->value('id');

        $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $unitId)
            ->getJson('/api/v1/closing/report?period=2024-01')
            ->assertOk()
            ->assertJsonPath('period', '2024-01')
            ->assertJsonPath('vat.output', '0.00')
            ->assertJsonPath('vat.input_creditable', '0.00')
            ->assertJsonPath('vat.input_total', '0.00')
            ->assertJsonPath('vat.net', '0.00')
            ->assertJsonPath('vat.unclassified_invoices', 0)
            ->assertJsonCount(0, 'totals');

        $salesInvoice = DB::table('sales_invoices')->firstOrFail();
        DB::table('sales_invoices')->where('id', $salesInvoice->id)->update([
            'dpp' => '1000000.00',
            'tax_amount' => '110000.00',
            'tax_invoice_date' => '2026-10-15',
        ]);

        $vendorInvoice = DB::table('vendor_invoices')
            ->where('business_unit_id', $salesInvoice->business_unit_id)
            ->first();
        if ($vendorInvoice) {
            DB::table('vendor_invoices')->where('id', $vendorInvoice->id)->update([
                'dpp' => '2000000.00',
                'tax_amount' => '220000.00',
                'input_tax_creditable' => true,
                'tax_invoice_date' => '2026-10-20',
            ]);
        }

        $res = $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $salesInvoice->business_unit_id)
            ->getJson('/api/v1/closing/report?period=2026-10')
            ->assertOk()
            ->assertJsonPath('vat.output', '110000.00');

        if ($vendorInvoice) {
            $res->assertJsonPath('vat.input_creditable', '220000.00')
                ->assertJsonPath('vat.input_total', '220000.00')
                ->assertJsonPath('vat.net', '-110000.00');
        }
    }

    public function test_mass_analytics_combines_grams_and_kilograms_and_excludes_boxes(): void
    {
        $this->seed(DemoSeeder::class);
        $owner = User::where('role', 'OWNER')->firstOrFail();
        $unit = DB::table('business_units')->firstOrFail();
        $item = DB::table('items')->where('item_type', '!=', 'SERVICE')->firstOrFail();
        $this->actingAs($owner)->withHeader('X-Business-Unit-Id', $unit->id);
        foreach (['g' => '0.01', 'Kg' => '2', 'Box' => '5'] as $uom => $qty) {
            $this->postJson('/api/v1/inventory/adjustments', [
                'type' => 'ADJUSTMENT_IN', 'site' => 'METRIC', 'warehouse' => 'METRIC',
                'item_id' => $item->id, 'reference' => fake()->uuid(), 'reason' => 'Fixture metric',
                'uom' => $uom, 'qty' => $qty,
            ])->assertCreated();
        }
        $report = $this->getJson('/api/v1/inventory/analytics?uom=Kg')->assertOk();
        $row = collect($report->json('stock_by_warehouse'))->firstWhere('warehouse', 'METRIC');
        $this->assertEquals(2.00001, $row['positive_balance']);
    }

    public function test_inventory_analytics_returns_item_warehouse_trend_and_sankey_data(): void
    {
        $this->seed(RichDemoSeeder::class);

        $owner = User::where('role', 'OWNER')->firstOrFail();
        $bmu = DB::table('business_units')->where('code', 'BMU')->firstOrFail();
        $bssp = DB::table('business_units')->where('code', 'BSSP')->firstOrFail();
        $adminBssp = User::where('role', 'ADMIN_UNIT')->where('business_unit_id', $bssp->id)->firstOrFail();

        $res = $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $bmu->id)
            ->getJson('/api/v1/inventory/analytics?days=90')
            ->assertOk();

        $data = $res->json();
        $active = $data['summary']['active_uom'];
        $this->assertSame($data['summary']['available_uoms'][0]['uom'], $active);
        $this->assertSame([$active], array_values(array_unique(array_column($data['stock_by_item'], 'uom'))));
        $this->assertGreaterThan(0, $data['summary']['total_locations']);
        $this->assertGreaterThan(0, $data['summary']['total_items']);
        $this->assertGreaterThan(0, $data['summary']['movements_count']);
        $this->assertNotEmpty($data['stock_by_item']);
        $this->assertNotEmpty($data['stock_by_warehouse']);
        $this->assertNotEmpty($data['movement_trend']);
        $this->assertNotEmpty($data['movement_by_kind']);
        $this->assertNotEmpty($data['flow_sankey']['nodes']);
        $this->assertNotEmpty($data['flow_sankey']['links']);

        // UoM filter scopes results cleanly
        $kgRes = $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $bmu->id)
            ->getJson('/api/v1/inventory/analytics?days=90&uom=Kg')
            ->assertOk();
        $this->assertSame('Kg', $kgRes->json('summary.active_uom'));
        foreach ($kgRes->json('stock_by_item') as $item) {
            $this->assertSame('Kg', $item['uom']);
        }

        // Cross-unit isolation enforced for ADMIN_UNIT
        $this->actingAs($adminBssp)
            ->withHeader('X-Business-Unit-Id', (string) $bmu->id)
            ->getJson('/api/v1/inventory/analytics?days=90')
            ->assertForbidden();
    }
}