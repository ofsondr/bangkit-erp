<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\ItemClassification;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ItemClassificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_seeders_classify_packaging_and_materials_as_non_sellable(): void
    {
        $this->seed(DatabaseSeeder::class);

        $expected = [
            'PACK-VAC' => [ItemClassification::RAW_MATERIAL, false, true],
            'PACK-THERMO' => [ItemClassification::RAW_MATERIAL, false, true],
            'FEED-BR1' => [ItemClassification::RAW_MATERIAL, false, true],
            'FEED-BR2' => [ItemClassification::RAW_MATERIAL, false, true],
            'DOC-FS' => [ItemClassification::RAW_MATERIAL, false, true],
            'OVK-NDIB' => [ItemClassification::RAW_MATERIAL, false, true],
            'LOG-COLD' => [ItemClassification::SERVICE, false, true],
            'EQ-NIPPLE' => [ItemClassification::CONSUMABLE, false, true],
            'LIVE-BIRD' => [ItemClassification::SALES_GOODS, true, true],
            'SBB' => [ItemClassification::SALES_GOODS, true, true],
            'SBL' => [ItemClassification::SALES_GOODS, true, true],
            'BONELESS-DADA' => [ItemClassification::SALES_GOODS, true, true],
            'MAR-SPICY' => [ItemClassification::SALES_GOODS, true, true],
            'NUGGET-PRO' => [ItemClassification::SALES_GOODS, true, true],
        ];

        foreach ($expected as $sku => [$type, $sellable, $purchasable]) {
            $item = DB::table('items')->where('sku', $sku)->first();
            $this->assertNotNull($item, "Item {$sku} should exist.");
            $this->assertSame($type, $item->item_type, "Item {$sku} item_type mismatch.");
            $this->assertSame($sellable, (bool) $item->is_sellable, "Item {$sku} is_sellable mismatch.");
            $this->assertSame($purchasable, (bool) $item->is_purchasable, "Item {$sku} is_purchasable mismatch.");
        }

        // Verify no seeded sales order or customer PO uses non-sellable items
        $nonSellableSalesCount = DB::table('sales_order_items as soi')
            ->join('items as i', 'i.id', '=', 'soi.item_id')
            ->where(function ($query): void {
                $query->where('i.item_type', '!=', ItemClassification::SALES_GOODS)
                    ->orWhere('i.is_sellable', false);
            })
            ->count();
        $this->assertSame(0, $nonSellableSalesCount);

        foreach (DB::table('customer_purchase_orders')->pluck('items') as $json) {
            foreach (json_decode($json, true, flags: JSON_THROW_ON_ERROR) as $line) {
                $item = DB::table('items')->find($line['item_id']);
                $this->assertSame(ItemClassification::SALES_GOODS, $item->item_type);
                $this->assertTrue((bool) $item->is_sellable);
            }
        }
    }

    public function test_master_data_scopes_and_order_validation_enforce_item_classification(): void
    {
        $this->seed(DemoSeeder::class);

        $owner = User::where('role', 'OWNER')->firstOrFail();
        $bmu = DB::table('business_units')->where('code', 'BMU')->firstOrFail();
        $headers = ['X-Business-Unit-Id' => (string) $bmu->id];

        // Create a sales-only item (not purchasable) via Master Data API
        $salesOnlyId = $this->actingAs($owner)->postJson('/api/v1/admin/items', [
            'sku' => 'PROD-INTERNAL',
            'name' => 'Ayam Olahan Produksi Internal',
            'category' => 'OTHER',
            'item_type' => ItemClassification::SALES_GOODS,
            'is_purchasable' => false,
            'default_uom' => 'Kg',
            'is_active' => true,
        ])->assertCreated()->json('data.id');

        $this->assertDatabaseHas('items', [
            'id' => $salesOnlyId,
            'item_type' => ItemClassification::SALES_GOODS,
            'is_sellable' => true,
            'is_purchasable' => false,
        ]);

        // Admin items endpoint supports item_type filter
        $materials = $this->actingAs($owner)
            ->getJson('/api/v1/admin/items?item_type=RAW_MATERIAL')
            ->assertOk()
            ->json('data');
        $materialSkus = array_column($materials, 'sku');
        $this->assertContains('PACK-VAC', $materialSkus);
        $this->assertNotContains('SBB', $materialSkus);

        // scope=sales returns ONLY Barang Jualan (no packaging/material/service)
        $salesMaster = $this->actingAs($owner)
            ->getJson('/api/v1/master-data?scope=sales', $headers)
            ->assertOk()
            ->json('items');
        $salesSkus = array_column($salesMaster, 'sku');
        $this->assertContains('SBB', $salesSkus);
        $this->assertContains('PROD-INTERNAL', $salesSkus);
        $this->assertNotContains('PACK-VAC', $salesSkus);
        $this->assertNotContains('FEED-BR1', $salesSkus);
        $this->assertNotContains('LOG-COLD', $salesSkus);

        // scope=purchasing returns materials, services, and purchasable goods, but excludes non-purchasable sales-only items
        $purchasingMaster = $this->actingAs($owner)
            ->getJson('/api/v1/master-data?scope=purchasing', $headers)
            ->assertOk()
            ->json('items');
        $purchasingSkus = array_column($purchasingMaster, 'sku');
        $this->assertContains('PACK-VAC', $purchasingSkus);
        $this->assertContains('LOG-COLD', $purchasingSkus);
        $this->assertContains('SBB', $purchasingSkus);
        $this->assertNotContains('PROD-INTERNAL', $purchasingSkus);

        $packVac = DB::table('items')->where('sku', 'PACK-VAC')->firstOrFail();
        $logCold = DB::table('items')->where('sku', 'LOG-COLD')->firstOrFail();
        $sbb = DB::table('items')->where('sku', 'SBB')->firstOrFail();
        $vendor = DB::table('vendors')->where('code', 'EXT-PACK')->firstOrFail();
        $term = DB::table('payment_terms')->firstOrFail();

        $customerId = $this->actingAs($owner)->postJson('/api/v1/customers', [
            'name' => 'Pelanggan Uji Klasifikasi',
        ], $headers)->assertCreated()->json('data.id');

        // SO pelanggan rejects material (PACK-VAC) and service (LOG-COLD)
        $this->actingAs($owner)->postJson('/api/v1/sales-orders', [
            'date' => '2026-12-29',
            'customer_id' => $customerId,
            'items' => [['item_id' => $packVac->id, 'qty' => 2, 'uom' => 'Box', 'unit_price' => 50000]],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['items.0.item_id']);

        $this->actingAs($owner)->postJson('/api/v1/sales-orders', [
            'date' => '2026-12-29',
            'customer_id' => $customerId,
            'items' => [['item_id' => $logCold->id, 'qty' => 1, 'uom' => 'Trip', 'unit_price' => 900000]],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['items.0.item_id']);

        // SO pelanggan accepts Barang Jualan (SBB and sales-only PROD-INTERNAL)
        $this->actingAs($owner)->postJson('/api/v1/sales-orders', [
            'date' => '2026-12-29',
            'customer_id' => $customerId,
            'items' => [
                ['item_id' => $sbb->id, 'qty' => 10, 'uom' => 'Kg', 'unit_price' => 38000],
                ['item_id' => $salesOnlyId, 'qty' => 5, 'uom' => 'Kg', 'unit_price' => 62000],
            ],
        ], $headers)->assertCreated();

        // PO pelanggan rejects material (PACK-VAC) and accepts Barang Jualan (SBB)
        $this->actingAs($owner)->postJson('/api/v1/customer-purchase-orders', [
            'customer_id' => $customerId,
            'po_number' => 'CPO-MAT-001',
            'date' => '2026-12-29',
            'requested_delivery_date' => '2026-12-30',
            'items' => [['item_id' => $packVac->id, 'qty' => 3, 'uom' => 'Box', 'unit_price' => 50000]],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['items.0.item_id']);

        $cpoId = $this->actingAs($owner)->postJson('/api/v1/customer-purchase-orders', [
            'customer_id' => $customerId,
            'po_number' => 'CPO-GOOD-001',
            'date' => '2026-12-29',
            'requested_delivery_date' => '2026-12-30',
            'items' => [['item_id' => $salesOnlyId, 'qty' => 2, 'uom' => 'Kg', 'unit_price' => 62000]],
        ], $headers)->assertCreated()->json('data.id');

        // Reclassifying item to RAW_MATERIAL blocks subsequent CPO validation/conversion
        $this->actingAs($owner)->putJson("/api/v1/admin/items/{$salesOnlyId}", [
            'sku' => 'PROD-INTERNAL',
            'name' => 'Ayam Olahan Produksi Internal',
            'category' => 'OTHER',
            'item_type' => ItemClassification::RAW_MATERIAL,
            'is_purchasable' => true,
            'default_uom' => 'Kg',
            'is_active' => true,
        ])->assertOk();

        $this->assertDatabaseHas('items', [
            'id' => $salesOnlyId,
            'item_type' => ItemClassification::RAW_MATERIAL,
            'is_sellable' => false,
            'is_purchasable' => true,
        ]);

        $this->actingAs($owner)
            ->postJson("/api/v1/customer-purchase-orders/{$cpoId}/validate", [], $headers)
            ->assertUnprocessable();

        // Toggle back to non-purchasable sales goods to test vendor PO/PR rejection
        $this->actingAs($owner)->putJson("/api/v1/admin/items/{$salesOnlyId}", [
            'sku' => 'PROD-INTERNAL',
            'name' => 'Ayam Olahan Produksi Internal',
            'category' => 'OTHER',
            'item_type' => ItemClassification::SALES_GOODS,
            'is_purchasable' => false,
            'default_uom' => 'Kg',
            'is_active' => true,
        ])->assertOk();

        // PO vendor accepts material (PACK-VAC), service (LOG-COLD), and purchasable goods (SBB)
        $this->actingAs($owner)->postJson('/api/v1/purchase-orders', [
            'vendor_id' => $vendor->id,
            'payment_term_id' => $term->id,
            'order_date' => '2026-12-29',
            'items' => [
                ['item_id' => $packVac->id, 'qty' => 20, 'uom' => 'Box', 'unit_price' => 45000],
                ['item_id' => $logCold->id, 'qty' => 1, 'uom' => 'Trip', 'unit_price' => 950000],
                ['item_id' => $sbb->id, 'qty' => 50, 'uom' => 'Kg', 'unit_price' => 32000],
            ],
        ], $headers)->assertCreated();

        // PO vendor & PR reject item with is_purchasable = false
        $this->actingAs($owner)->postJson('/api/v1/purchase-orders', [
            'vendor_id' => $vendor->id,
            'payment_term_id' => $term->id,
            'order_date' => '2026-12-29',
            'items' => [
                ['item_id' => $salesOnlyId, 'qty' => 5, 'uom' => 'Kg', 'unit_price' => 40000],
            ],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['items.0.item_id']);

        $this->actingAs($owner)->postJson('/api/v1/purchase-requests', [
            'request_date' => '2026-12-29',
            'items' => [
                ['item_id' => $salesOnlyId, 'qty' => 5, 'uom' => 'Kg'],
            ],
        ], $headers)->assertUnprocessable()->assertJsonValidationErrors(['items.0.item_id']);
    }

    public function test_item_classification_migration_backfills_existing_rows_and_rolls_back_cleanly(): void
    {
        $migration = require database_path('migrations/2026_12_30_000003_add_item_classification.php');
        $migration->down();

        $now = now();
        $ids = [];
        foreach ([
            ['SKU-PACK', 'Plastik Kemasan', 'PACKAGING', 'Box'],
            ['SKU-FEED', 'Pakan Starter', 'FEED', 'Sak'],
            ['SKU-LOG', 'Jasa Pengiriman', 'LOGISTICS', 'Trip'],
            ['EQ-FAN', 'Kipas Kandang', 'OTHER', 'Pcs'],
            ['SKU-SBB', 'Karkas SBB', 'SBB_SBL', 'Kg'],
        ] as [$sku, $name, $category, $uom]) {
            $ids[$sku] = DB::table('items')->insertGetId([
                'sku' => $sku,
                'name' => $name,
                'category' => $category,
                'default_uom' => $uom,
                'is_active' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $migration->up();

        $this->assertDatabaseHas('items', ['id' => $ids['SKU-PACK'], 'item_type' => 'RAW_MATERIAL', 'is_sellable' => false, 'is_purchasable' => true]);
        $this->assertDatabaseHas('items', ['id' => $ids['SKU-FEED'], 'item_type' => 'RAW_MATERIAL', 'is_sellable' => false, 'is_purchasable' => true]);
        $this->assertDatabaseHas('items', ['id' => $ids['SKU-LOG'], 'item_type' => 'SERVICE', 'is_sellable' => false, 'is_purchasable' => true]);
        $this->assertDatabaseHas('items', ['id' => $ids['EQ-FAN'], 'item_type' => 'CONSUMABLE', 'is_sellable' => false, 'is_purchasable' => true]);
        $this->assertDatabaseHas('items', ['id' => $ids['SKU-SBB'], 'item_type' => 'SALES_GOODS', 'is_sellable' => true, 'is_purchasable' => true]);
    }
}
