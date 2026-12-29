<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('legacy_purchase_orders', function (Blueprint $table) {
            $table->id();
            $table->string('business_unit_name', 100);
            $table->string('legacy_po_number', 100);
            $table->string('vendor_name', 150);
            $table->date('po_date')->nullable();
            $table->decimal('total_amount', 15, 2)->nullable();
            $table->string('status_note', 100)->nullable();
            $table->json('raw_payload')->nullable();
            $table->timestamp('imported_at');
            $table->index('legacy_po_number');
            $table->index('vendor_name');
        });

        Schema::create('leads', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150);
            $table->string('company', 150)->nullable();
            $table->string('email', 150);
            $table->string('phone', 30)->nullable();
            $table->string('product', 30);
            $table->text('message');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('leads');
        Schema::dropIfExists('legacy_purchase_orders');
    }
};
