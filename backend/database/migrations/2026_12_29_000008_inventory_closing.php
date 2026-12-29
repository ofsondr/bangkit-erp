<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['goods_receipts', 'shipments'] as $table) {
            Schema::table($table, function (Blueprint $t) {
                $t->string('site', 32)->default('MAIN');
                $t->string('warehouse', 32)->default('MAIN');
            });
        }
        Schema::create('stock_transfers', function (Blueprint $t) {
            $t->id();
            $t->foreignId('business_unit_id')->constrained();
            $t->foreignId('destination_unit_id')->constrained('business_units');
            foreach (['from_site', 'from_warehouse', 'to_site', 'to_warehouse'] as $column) {
                $t->string($column, 32);
            }
            $t->foreignId('item_id')->constrained();
            $t->string('uom', 20);
            $t->decimal('qty', 12, 2);
            $t->uuid('reference');
            $t->unique(['business_unit_id', 'reference']);
            $t->date('date');
            $t->foreignId('created_by')->constrained('users');
        });
        DB::statement("CREATE VIEW stock_movements AS
            SELECT g.business_unit_id, g.site, g.warehouse, p.item_id, i.uom, i.qty_received AS qty,
            'PO_RECEIPT' AS kind, g.id AS document_id, i.id AS line_id, g.received_date AS movement_date
            FROM goods_receipts g JOIN goods_receipt_items i ON i.goods_receipt_id=g.id JOIN purchase_order_items p ON p.id=i.purchase_order_item_id
            UNION ALL SELECT s.business_unit_id,s.site,s.warehouse,i.item_id,i.uom,-i.qty,'SO_DELIVERY',s.id,i.id,s.date
            FROM shipments s JOIN sales_order_items i ON i.sales_order_id=s.sales_order_id
            UNION ALL SELECT r.business_unit_id,s.site,s.warehouse,i.item_id,i.uom,i.qty,'SO_RETURN',r.id,i.id,r.date
            FROM sales_returns r JOIN shipments s ON s.id=r.shipment_id JOIN sales_order_items i ON i.sales_order_id=s.sales_order_id
            UNION ALL SELECT business_unit_id,from_site,from_warehouse,item_id,uom,-qty,'TRANSFER_OUT',id,id,date FROM stock_transfers
            UNION ALL SELECT destination_unit_id,to_site,to_warehouse,item_id,uom,qty,'TRANSFER_IN',id,id,date FROM stock_transfers");
        DB::statement("CREATE VIEW closing_entries AS
            SELECT business_unit_id, date AS entry_date, 'AR_INVOICE' AS kind, id AS document_id, 'AR' AS debit, 'SALES_GROSS' AS credit, total_amount AS amount FROM sales_invoices
            UNION ALL SELECT business_unit_id,date,'AR_RECEIPT',id,'CASH','AR',amount FROM payment_receipts
            UNION ALL SELECT business_unit_id,invoice_date,'AP_INVOICE',id,'PURCHASES_GROSS','AP',total_amount FROM vendor_invoices
            UNION ALL SELECT business_unit_id,payment_date,'AP_PAYMENT',id,'AP','CASH',amount FROM payments");
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS closing_entries');
        DB::statement('DROP VIEW IF EXISTS stock_movements');
        foreach (['goods_receipts', 'shipments'] as $table) {
            Schema::table($table, fn (Blueprint $t) => $t->dropColumn(['site', 'warehouse']));
        }
        Schema::dropIfExists('stock_transfers');
    }
};
