<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customer_purchase_orders', function (Blueprint $t) {
            $t->id();
            $t->foreignId('business_unit_id')->constrained();
            $t->foreignId('customer_id')->constrained();
            $t->string('po_number', 80);
            $t->unique(['customer_id', 'po_number']);
            $t->date('date');
            $t->date('requested_delivery_date');
            $t->json('attachment')->nullable();
            $t->json('items');
            $t->decimal('total_amount', 15, 2);
            $t->decimal('tax_amount', 15, 2);
            $t->string('status', 16);
            $t->foreignId('created_by')->constrained('users');
            $t->timestamps();
        });
        Schema::create('customer_po_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('customer_purchase_order_id')->constrained();
            $t->foreignId('user_id')->constrained();
            $t->string('status', 16);
            $t->string('reason')->nullable();
            $t->timestamp('created_at');
        });
        // SQLite can add a nullable reference in place, keeping dependent inventory views valid.
        if (DB::getDriverName() === 'sqlite') {
            DB::statement('ALTER TABLE sales_orders ADD COLUMN customer_purchase_order_id INTEGER REFERENCES customer_purchase_orders(id)');
            Schema::table('sales_orders', fn (Blueprint $t) => $t->unique('customer_purchase_order_id'));

            return;
        }
        Schema::table('sales_orders', function (Blueprint $t) {
            $t->foreignId('customer_purchase_order_id')->nullable()->constrained();
            $t->unique('customer_purchase_order_id');
        });
    }

    public function down(): void
    {
        Schema::table('sales_orders', function (Blueprint $t) {
            if (DB::getDriverName() !== 'sqlite') {
                $t->dropForeign(['customer_purchase_order_id']);
            }
            $t->dropUnique(['customer_purchase_order_id']);
            $t->dropColumn('customer_purchase_order_id');
        });
        Schema::dropIfExists('customer_po_events');
        Schema::dropIfExists('customer_purchase_orders');
    }
};
