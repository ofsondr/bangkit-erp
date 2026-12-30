<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('goods_receipt_items', function (Blueprint $table) {
            $table->boolean('affects_inventory')->default(true);
        });
        $this->replaceView('WHERE i.affects_inventory');
    }

    public function down(): void
    {
        $this->replaceView('');
        Schema::table('goods_receipt_items', function (Blueprint $table) {
            $table->dropColumn('affects_inventory');
        });
    }

    private function replaceView(string $receiptFilter): void
    {
        DB::statement('DROP VIEW IF EXISTS stock_movements');
        DB::statement("CREATE VIEW stock_movements AS
            SELECT g.business_unit_id, g.site, g.warehouse, p.item_id, i.uom, i.qty_received AS qty,
            'PO_RECEIPT' AS kind, g.id AS document_id, i.id AS line_id, g.received_date AS movement_date
            FROM goods_receipts g JOIN goods_receipt_items i ON i.goods_receipt_id=g.id JOIN purchase_order_items p ON p.id=i.purchase_order_item_id {$receiptFilter}
            UNION ALL SELECT s.business_unit_id,s.site,s.warehouse,i.item_id,i.uom,-i.qty,'SO_DELIVERY',s.id,i.id,s.date
            FROM shipments s JOIN sales_order_items i ON i.sales_order_id=s.sales_order_id
            UNION ALL SELECT r.business_unit_id,s.site,s.warehouse,i.item_id,i.uom,i.qty,'SO_RETURN',r.id,i.id,r.date
            FROM sales_returns r JOIN shipments s ON s.id=r.shipment_id JOIN sales_order_items i ON i.sales_order_id=s.sales_order_id
            UNION ALL SELECT business_unit_id,from_site,from_warehouse,item_id,uom,-qty,'TRANSFER_OUT',id,id,date FROM stock_transfers
            UNION ALL SELECT destination_unit_id,to_site,to_warehouse,item_id,uom,qty,'TRANSFER_IN',id,id,date FROM stock_transfers
            UNION ALL SELECT business_unit_id,site,warehouse,item_id,uom,qty,type,id,id,date FROM stock_adjustments");
    }
};
