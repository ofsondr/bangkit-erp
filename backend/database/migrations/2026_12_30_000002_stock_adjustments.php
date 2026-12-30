<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_adjustments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('business_unit_id')->constrained();
            $t->string('type', 24);
            $t->string('site', 32);
            $t->string('warehouse', 32);
            $t->foreignId('item_id')->constrained();
            $t->string('uom', 20);
            $t->decimal('qty', 12, 2);
            $t->decimal('before_balance', 12, 2)->default(0);
            $t->decimal('after_balance', 12, 2)->default(0);
            $t->date('date');
            $t->string('reason', 500);
            $t->uuid('reference');
            $t->unique(['business_unit_id', 'reference']);
            $t->foreignId('created_by')->constrained('users');
            $t->timestamps();
            $t->index(['business_unit_id', 'date']);
            $t->index(
                ['business_unit_id', 'site', 'warehouse', 'item_id', 'uom'],
                'stock_adjustments_location_idx'
            );
        });

        DB::statement('DROP VIEW IF EXISTS stock_movements');
        DB::statement("CREATE VIEW stock_movements AS
            SELECT g.business_unit_id, g.site, g.warehouse, p.item_id, i.uom, i.qty_received AS qty,
            'PO_RECEIPT' AS kind, g.id AS document_id, i.id AS line_id, g.received_date AS movement_date
            FROM goods_receipts g JOIN goods_receipt_items i ON i.goods_receipt_id=g.id JOIN purchase_order_items p ON p.id=i.purchase_order_item_id
            UNION ALL SELECT s.business_unit_id,s.site,s.warehouse,i.item_id,i.uom,-i.qty,'SO_DELIVERY',s.id,i.id,s.date
            FROM shipments s JOIN sales_order_items i ON i.sales_order_id=s.sales_order_id
            UNION ALL SELECT r.business_unit_id,s.site,s.warehouse,i.item_id,i.uom,i.qty,'SO_RETURN',r.id,i.id,r.date
            FROM sales_returns r JOIN shipments s ON s.id=r.shipment_id JOIN sales_order_items i ON i.sales_order_id=s.sales_order_id
            UNION ALL SELECT business_unit_id,from_site,from_warehouse,item_id,uom,-qty,'TRANSFER_OUT',id,id,date FROM stock_transfers
            UNION ALL SELECT destination_unit_id,to_site,to_warehouse,item_id,uom,qty,'TRANSFER_IN',id,id,date FROM stock_transfers
            UNION ALL SELECT business_unit_id,site,warehouse,item_id,uom,qty,type,id,id,date FROM stock_adjustments");
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS stock_movements');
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
        Schema::dropIfExists('stock_adjustments');
    }
};
