<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const LINES = ['purchase_order_items', 'sales_order_items'];

    private const INVOICES = ['sales_invoices', 'vendor_invoices'];

    public function up(): void
    {
        Schema::table('items', fn (Blueprint $t) => $t->string('tax_code', 20)->nullable());
        Schema::table('vendor_invoices', fn (Blueprint $t) => $t->boolean('input_tax_creditable')->default(false));
        foreach (self::LINES as $name) {
            Schema::table($name, function (Blueprint $t) {
                $t->string('tax_code', 20)->nullable();
                $t->string('tax_reason')->nullable();
                $t->decimal('dpp', 15, 2)->nullable();
                $t->decimal('tax_amount', 15, 2)->nullable();
            });
        }
        foreach (self::INVOICES as $name) {
            Schema::table($name, function (Blueprint $t) {
                $t->decimal('dpp', 15, 2)->nullable();
                $t->decimal('tax_amount', 15, 2)->nullable();
                $t->string('tax_invoice_number', 60)->nullable();
                $t->date('tax_invoice_date')->nullable();
                $t->json('tax_lines')->nullable();
            });
        }
    }

    public function down(): void
    {
        Schema::table('vendor_invoices', fn (Blueprint $t) => $t->dropColumn('input_tax_creditable'));
        foreach (self::INVOICES as $name) {
            Schema::table($name, fn (Blueprint $t) => $t->dropColumn(['dpp', 'tax_amount', 'tax_invoice_number', 'tax_invoice_date', 'tax_lines']));
        }
        foreach (self::LINES as $name) {
            Schema::table($name, fn (Blueprint $t) => $t->dropColumn(['tax_code', 'tax_reason', 'dpp', 'tax_amount']));
        }
        Schema::table('items', fn (Blueprint $t) => $t->dropColumn('tax_code'));
    }
};
