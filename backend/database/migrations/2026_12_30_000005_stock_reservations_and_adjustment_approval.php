<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_reservations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_unit_id')->constrained();
            $table->string('site', 32);
            $table->string('warehouse', 32);
            $table->foreignId('item_id')->constrained();
            $table->string('uom', 20);
            $table->decimal('qty', 12, 2);
            $table->decimal('fulfilled_qty', 12, 2)->default(0);
            $table->foreignId('sales_order_id')->nullable()->constrained('sales_orders');
            $table->foreignId('sales_order_item_id')->nullable()->constrained('sales_order_items');
            $table->string('status', 24)->default('ACTIVE');
            $table->uuid('reference');
            $table->string('notes', 500)->nullable();
            $table->foreignId('created_by')->constrained('users');
            $table->foreignId('released_by')->nullable()->constrained('users');
            $table->timestamp('released_at')->nullable();
            $table->foreignId('fulfilled_by')->nullable()->constrained('users');
            $table->timestamp('fulfilled_at')->nullable();
            $table->timestamps();

            $table->unique(['business_unit_id', 'reference']);
            $table->index(
                ['business_unit_id', 'site', 'warehouse', 'item_id', 'uom', 'status'],
                'stock_reservations_loc_status_idx'
            );
            $table->index(
                ['business_unit_id', 'sales_order_id', 'status'],
                'stock_reservations_so_status_idx'
            );
        });

        DB::statement('DROP VIEW IF EXISTS stock_movements');

        Schema::table('stock_adjustments', function (Blueprint $table) {
            $table->string('status', 24)->default('APPROVED')->after('reference');
            $table->foreignId('approved_by')->nullable()->after('created_by')->constrained('users');
            $table->timestamp('approved_at')->nullable()->after('approved_by');
            $table->foreignId('rejected_by')->nullable()->after('approved_at')->constrained('users');
            $table->timestamp('rejected_at')->nullable()->after('rejected_by');
            $table->string('rejection_reason', 500)->nullable()->after('rejected_at');
            $table->index(['business_unit_id', 'status'], 'stock_adjustments_unit_status_idx');
        });

        $this->createStockMovementsView("WHERE status = 'APPROVED'");
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS stock_movements');

        Schema::table('stock_adjustments', function (Blueprint $table) {
            $table->dropIndex('stock_adjustments_unit_status_idx');
            $table->dropConstrainedForeignId('approved_by');
            $table->dropConstrainedForeignId('rejected_by');
            $table->dropColumn(['status', 'approved_at', 'rejected_at', 'rejection_reason']);
        });

        $this->createStockMovementsView('');

        Schema::dropIfExists('stock_reservations');
    }

    private function createStockMovementsView(string $adjustmentFilter): void
    {
        DB::statement('DROP VIEW IF EXISTS stock_movements');
        DB::statement("CREATE VIEW stock_movements AS
            SELECT g.business_unit_id, g.site, g.warehouse, p.item_id, i.uom, i.qty_received AS qty,
            'PO_RECEIPT' AS kind, g.id AS document_id, i.id AS line_id, g.received_date AS movement_date
            FROM goods_receipts g JOIN goods_receipt_items i ON i.goods_receipt_id=g.id JOIN purchase_order_items p ON p.id=i.purchase_order_item_id WHERE i.affects_inventory
            UNION ALL SELECT s.business_unit_id,s.site,s.warehouse,i.item_id,i.uom,-i.qty,'SO_DELIVERY',s.id,i.id,s.date
            FROM shipments s JOIN sales_order_items i ON i.sales_order_id=s.sales_order_id
            UNION ALL SELECT r.business_unit_id,s.site,s.warehouse,i.item_id,i.uom,i.qty,'SO_RETURN',r.id,i.id,r.date
            FROM sales_returns r JOIN shipments s ON s.id=r.shipment_id JOIN sales_order_items i ON i.sales_order_id=s.sales_order_id
            UNION ALL SELECT business_unit_id,from_site,from_warehouse,item_id,uom,-qty,'TRANSFER_OUT',id,id,date FROM stock_transfers
            UNION ALL SELECT destination_unit_id,to_site,to_warehouse,item_id,uom,qty,'TRANSFER_IN',id,id,date FROM stock_transfers
            UNION ALL SELECT business_unit_id,site,warehouse,item_id,uom,qty,type,id,id,date FROM stock_adjustments {$adjustmentFilter}");
    }
};
