<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customers', function (Blueprint $t) {
            $t->id();
            $t->foreignId('business_unit_id')->constrained();
            $t->string('name', 150);
            $t->foreignId('linked_business_unit_id')->nullable()->constrained('business_units');
            $t->unique(['business_unit_id', 'linked_business_unit_id']);
            $t->timestamps();
        });
        Schema::create('sales_orders', function (Blueprint $t) {
            $t->id();
            $t->foreignId('business_unit_id')->constrained();
            $t->string('number', 60);
            $t->unique(['business_unit_id', 'number']);
            $t->date('date');
            $t->foreignId('created_by')->constrained('users');
            $t->foreignId('customer_id')->constrained();
            $t->foreignId('purchase_order_id')->nullable()->unique()->constrained();
            $t->decimal('tax_amount', 15, 2);
            $t->decimal('total_amount', 15, 2);
            $t->timestamps();
        });
        Schema::create('sales_order_items', function (Blueprint $t) {
            $t->id();
            $t->foreignId('business_unit_id')->constrained();
            $t->foreignId('sales_order_id')->constrained();
            $t->foreignId('item_id')->constrained();
            $t->decimal('qty', 12, 2);
            $t->string('uom', 20);
            $t->decimal('unit_price', 15, 2);
            $t->decimal('subtotal', 15, 2);
            $t->timestamps();
        });
        Schema::create('shipments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('business_unit_id')->constrained();
            $t->string('number', 60);
            $t->unique(['business_unit_id', 'number']);
            $t->date('date');
            $t->foreignId('created_by')->constrained('users');
            $t->foreignId('sales_order_id')->unique()->constrained();
            $t->timestamps();
        });
        Schema::create('sales_returns', function (Blueprint $t) {
            $t->id();
            $t->foreignId('business_unit_id')->constrained();
            $t->foreignId('shipment_id')->unique()->constrained();
            $t->string('number', 60);
            $t->unique(['business_unit_id', 'number']);
            $t->date('date');
            $t->string('reason');
            $t->foreignId('created_by')->constrained('users');
            $t->timestamps();
        });
        Schema::create('sales_invoices', function (Blueprint $t) {
            $t->id();
            $t->foreignId('business_unit_id')->constrained();
            $t->string('number', 60);
            $t->unique(['business_unit_id', 'number']);
            $t->date('date');
            $t->foreignId('created_by')->constrained('users');
            $t->foreignId('shipment_id')->unique()->constrained();
            $t->date('due_date');
            $t->decimal('total_amount', 15, 2);
            $t->decimal('paid_amount', 15, 2)->default(0);
            $t->timestamps();
        });
        Schema::create('payment_receipts', function (Blueprint $t) {
            $t->id();
            $t->foreignId('business_unit_id')->constrained();
            $t->string('number', 60);
            $t->unique(['business_unit_id', 'number']);
            $t->date('date');
            $t->foreignId('created_by')->constrained('users');
            $t->foreignId('sales_invoice_id')->constrained();
            $t->decimal('amount', 15, 2);
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_receipts');
        Schema::dropIfExists('sales_invoices');
        Schema::dropIfExists('sales_returns');
        Schema::dropIfExists('shipments');
        Schema::dropIfExists('sales_order_items');
        Schema::dropIfExists('sales_orders');
        Schema::dropIfExists('customers');
    }
};
