<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_reservations', function (Blueprint $table) {
            $table->foreignId('business_unit_id')->constrained();
            $table->foreignId('sales_order_id')->constrained();
            $table->foreignId('item_id')->constrained();
            $table->string('site', 32);
            $table->string('warehouse', 32);
            $table->string('uom', 20);
            $table->decimal('qty', 16, 2);
            $table->primary(['sales_order_id', 'item_id', 'uom']);
            $table->index(['business_unit_id', 'site', 'warehouse', 'item_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_reservations');
    }
};
