<?php

namespace Tests\Feature;

use Database\Seeders\DemoSeeder;
use Database\Seeders\DemoTransactionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DemoSeedersTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_seeders_create_four_real_entities_and_idempotent_transactions(): void
    {
        putenv('BANGKIT_DEMO_PASSWORD=DemoPassword123!');

        try {
            $this->seed(DemoSeeder::class);
            $this->seed(DemoTransactionsSeeder::class);
            $this->seed(DemoTransactionsSeeder::class);
        } finally {
            putenv('BANGKIT_DEMO_PASSWORD');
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
