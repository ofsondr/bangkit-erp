<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\DemoSeeder;
use Database\Seeders\InventoryDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class InventoryClosingTest extends TestCase
{
    use RefreshDatabase;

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
}
