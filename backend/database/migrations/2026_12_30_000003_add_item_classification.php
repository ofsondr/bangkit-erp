<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('items', function (Blueprint $table) {
            $table->string('item_type', 30)->default('SALES_GOODS')->after('category');
            $table->boolean('is_sellable')->default(true)->after('item_type');
            $table->boolean('is_purchasable')->default(true)->after('is_sellable');
            $table->index(['is_active', 'item_type', 'is_sellable'], 'items_active_type_sellable_idx');
            $table->index(['is_active', 'is_purchasable'], 'items_active_purchasable_idx');
        });

        DB::table('items')
            ->whereIn('category', ['FEED', 'DOC', 'OVK', 'PACKAGING'])
            ->update([
                'item_type' => 'RAW_MATERIAL',
                'is_sellable' => false,
                'is_purchasable' => true,
            ]);

        DB::table('items')
            ->where('category', 'LOGISTICS')
            ->update([
                'item_type' => 'SERVICE',
                'is_sellable' => false,
                'is_purchasable' => true,
            ]);

        DB::table('items')
            ->where('sku', 'like', 'EQ-%')
            ->update([
                'item_type' => 'CONSUMABLE',
                'is_sellable' => false,
                'is_purchasable' => true,
            ]);

        DB::table('items')
            ->whereIn('category', ['LIVE_BIRD', 'SBB_SBL'])
            ->update([
                'item_type' => 'SALES_GOODS',
                'is_sellable' => true,
                'is_purchasable' => true,
            ]);
    }

    public function down(): void
    {
        Schema::table('items', function (Blueprint $table) {
            $table->dropIndex('items_active_type_sellable_idx');
            $table->dropIndex('items_active_purchasable_idx');
            $table->dropColumn(['item_type', 'is_sellable', 'is_purchasable']);
        });
    }
};
