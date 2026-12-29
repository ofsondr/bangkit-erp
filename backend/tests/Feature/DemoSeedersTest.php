<?php

namespace Tests\Feature;

use Database\Seeders\DemoSeeder;
use Database\Seeders\DemoTransactionsSeeder;
use Database\Seeders\OrderToCashDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class DemoSeedersTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_seeders_create_four_real_entities_and_idempotent_transactions(): void
    {
        $this->seed(DemoSeeder::class);
        $this->seed(DemoTransactionsSeeder::class);
        $this->seed(DemoTransactionsSeeder::class);
        $this->seed(OrderToCashDemoSeeder::class);
        $this->seed(OrderToCashDemoSeeder::class);
        $this->assertDatabaseCount('sales_orders', 1);
        $this->assertDatabaseHas('sales_invoices', ['total_amount' => 175000, 'paid_amount' => 50000]);

        $this->assertDatabaseHas('users', ['email' => 'superuser@bangkit.example', 'role' => 'SUPERADMIN', 'business_unit_id' => null]);
        $this->assertDatabaseHas('users', ['email' => 'owner@bangkit.example', 'role' => 'OWNER']);
        $this->assertDatabaseCount('users', 11);
        foreach (DB::table('users')->pluck('password') as $hash) {
            $this->assertTrue(Hash::check('superadmin', $hash));
        }

        $this->assertSame([
            'PT Bangkit Mitra Unggas',
            'PT Bangkit Setia Sentosa Primatama',
            'PT Gemilang Setia Sejahtera',
            'PT Mustika Mitra Mandiri',
        ], DB::table('business_units')->orderBy('name')->pluck('name')->all());

        $this->assertSame(9, DB::table('purchase_orders')->count());
        $this->assertSame(3, DB::table('purchase_orders')->where('is_intercompany', true)->count());
        $this->assertSame(4, DB::table('legacy_purchase_orders')->count());
        $this->assertSame(3, DB::table('leads')->count());
    }
}
