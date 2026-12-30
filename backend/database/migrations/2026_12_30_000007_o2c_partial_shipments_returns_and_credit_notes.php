<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('DROP VIEW IF EXISTS stock_movements');
        DB::statement('DROP VIEW IF EXISTS closing_entries');

        Schema::table('shipments', function (Blueprint $table) {
            $table->dropUnique(['sales_order_id']);
            $table->index('sales_order_id', 'shipments_sales_order_id_idx');
        });

        Schema::create('shipment_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_unit_id')->constrained();
            $table->foreignId('shipment_id')->constrained('shipments');
            $table->foreignId('sales_order_item_id')->constrained('sales_order_items');
            $table->foreignId('item_id')->constrained();
            $table->decimal('qty', 12, 2);
            $table->string('uom', 20);
            $table->boolean('affects_inventory')->default(true);
            $table->timestamps();

            $table->unique(['shipment_id', 'sales_order_item_id']);
            $table->index(['business_unit_id', 'sales_order_item_id'], 'shipment_items_unit_so_item_idx');
        });

        Schema::table('sales_returns', function (Blueprint $table) {
            $table->dropUnique(['shipment_id']);
            $table->index('shipment_id', 'sales_returns_shipment_id_idx');
        });

        Schema::create('sales_return_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_unit_id')->constrained();
            $table->foreignId('sales_return_id')->constrained('sales_returns');
            $table->foreignId('shipment_item_id')->constrained('shipment_items');
            $table->foreignId('sales_order_item_id')->constrained('sales_order_items');
            $table->foreignId('item_id')->constrained();
            $table->decimal('qty', 12, 2);
            $table->string('uom', 20);
            $table->decimal('unit_price', 15, 2);
            $table->decimal('subtotal', 15, 2);
            $table->string('tax_code', 20)->nullable();
            $table->decimal('dpp', 15, 2)->nullable();
            $table->decimal('tax_amount', 15, 2)->nullable();
            $table->string('tax_reason')->nullable();
            $table->boolean('affects_inventory')->default(true);
            $table->timestamps();

            $table->index(['business_unit_id', 'shipment_item_id'], 'sales_return_items_unit_ship_item_idx');
        });

        Schema::table('sales_invoices', function (Blueprint $table) {
            $table->decimal('credit_note_amount', 15, 2)->default(0)->after('paid_amount');
        });

        Schema::create('sales_credit_notes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_unit_id')->constrained();
            $table->string('number', 60);
            $table->date('date');
            $table->foreignId('sales_invoice_id')->constrained('sales_invoices');
            $table->foreignId('sales_return_id')->nullable()->unique()->constrained('sales_returns');
            $table->decimal('subtotal', 15, 2);
            $table->decimal('dpp', 15, 2)->nullable();
            $table->decimal('tax_amount', 15, 2)->nullable();
            $table->decimal('total_amount', 15, 2);
            $table->json('tax_lines')->nullable();
            $table->string('reason');
            $table->foreignId('created_by')->constrained('users');
            $table->timestamps();

            $table->unique(['business_unit_id', 'number']);
            $table->index(['business_unit_id', 'date']);
        });

        // Backfill existing shipments into shipment_items (safe for existing databases)
        $now = now();
        $existingShipments = DB::table('shipments')->get();
        foreach ($existingShipments as $shipment) {
            $orderItems = DB::table('sales_order_items as soi')
                ->join('items', 'items.id', '=', 'soi.item_id')
                ->where('soi.sales_order_id', $shipment->sales_order_id)
                ->select('soi.*', 'items.item_type')
                ->get();

            foreach ($orderItems as $oi) {
                DB::table('shipment_items')->insert([
                    'business_unit_id' => $shipment->business_unit_id,
                    'shipment_id' => $shipment->id,
                    'sales_order_item_id' => $oi->id,
                    'item_id' => $oi->item_id,
                    'qty' => $oi->qty,
                    'uom' => $oi->uom,
                    'affects_inventory' => $oi->item_type !== 'SERVICE',
                    'created_at' => $shipment->created_at ?? $now,
                    'updated_at' => $shipment->updated_at ?? $now,
                ]);
            }
        }

        // Backfill existing sales_returns into sales_return_items
        $existingReturns = DB::table('sales_returns')->get();
        foreach ($existingReturns as $ret) {
            $shipItems = DB::table('shipment_items as si')
                ->join('sales_order_items as soi', 'soi.id', '=', 'si.sales_order_item_id')
                ->where('si.shipment_id', $ret->shipment_id)
                ->select('si.id as shipment_item_id', 'si.sales_order_item_id', 'si.item_id', 'si.qty', 'si.uom', 'si.affects_inventory', 'soi.unit_price', 'soi.subtotal', 'soi.tax_code', 'soi.dpp', 'soi.tax_amount', 'soi.tax_reason')
                ->get();

            foreach ($shipItems as $si) {
                DB::table('sales_return_items')->insert([
                    'business_unit_id' => $ret->business_unit_id,
                    'sales_return_id' => $ret->id,
                    'shipment_item_id' => $si->shipment_item_id,
                    'sales_order_item_id' => $si->sales_order_item_id,
                    'item_id' => $si->item_id,
                    'qty' => $si->qty,
                    'uom' => $si->uom,
                    'unit_price' => $si->unit_price,
                    'subtotal' => $si->subtotal,
                    'tax_code' => $si->tax_code,
                    'dpp' => $si->dpp,
                    'tax_amount' => $si->tax_amount,
                    'tax_reason' => $si->tax_reason,
                    'affects_inventory' => (bool) $si->affects_inventory,
                    'created_at' => $ret->created_at ?? $now,
                    'updated_at' => $ret->updated_at ?? $now,
                ]);
            }
        }

        $this->createViews();
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS stock_movements');
        DB::statement('DROP VIEW IF EXISTS closing_entries');

        Schema::dropIfExists('sales_credit_notes');
        Schema::table('sales_invoices', function (Blueprint $table) {
            $table->dropColumn('credit_note_amount');
        });
        Schema::dropIfExists('sales_return_items');
        Schema::table('sales_returns', function (Blueprint $table) {
            $table->dropIndex('sales_returns_shipment_id_idx');
            $table->unique('shipment_id');
        });
        Schema::dropIfExists('shipment_items');
        Schema::table('shipments', function (Blueprint $table) {
            $table->dropIndex('shipments_sales_order_id_idx');
            $table->unique('sales_order_id');
        });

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
            UNION ALL SELECT business_unit_id,site,warehouse,item_id,uom,qty,type,id,id,date FROM stock_adjustments WHERE status = 'APPROVED'");

        DB::statement("CREATE VIEW closing_entries AS
            SELECT business_unit_id, date AS entry_date, 'AR_INVOICE' AS kind, id AS document_id, 'AR' AS debit, 'SALES_GROSS' AS credit, total_amount AS amount FROM sales_invoices
            UNION ALL SELECT business_unit_id,date,'AR_RECEIPT',id,'CASH','AR',amount FROM payment_receipts
            UNION ALL SELECT business_unit_id,invoice_date,'AP_INVOICE',id,'PURCHASES_GROSS','AP',total_amount FROM vendor_invoices
            UNION ALL SELECT business_unit_id,payment_date,'AP_PAYMENT',id,'AP','CASH',amount FROM payments");
    }

    private function createViews(): void
    {
        DB::statement("CREATE VIEW stock_movements AS
            SELECT g.business_unit_id, g.site, g.warehouse, p.item_id, i.uom, i.qty_received AS qty,
            'PO_RECEIPT' AS kind, g.id AS document_id, i.id AS line_id, g.received_date AS movement_date
            FROM goods_receipts g JOIN goods_receipt_items i ON i.goods_receipt_id=g.id JOIN purchase_order_items p ON p.id=i.purchase_order_item_id WHERE i.affects_inventory
            UNION ALL SELECT s.business_unit_id,s.site,s.warehouse,i.item_id,i.uom,-i.qty,'SO_DELIVERY',s.id,i.id,s.date
            FROM shipments s JOIN shipment_items i ON i.shipment_id=s.id WHERE i.affects_inventory
            UNION ALL SELECT r.business_unit_id,s.site,s.warehouse,i.item_id,i.uom,i.qty,'SO_RETURN',r.id,i.id,r.date
            FROM sales_returns r JOIN shipments s ON s.id=r.shipment_id JOIN sales_return_items i ON i.sales_return_id=r.id WHERE i.affects_inventory
            UNION ALL SELECT business_unit_id,from_site,from_warehouse,item_id,uom,-qty,'TRANSFER_OUT',id,id,date FROM stock_transfers
            UNION ALL SELECT destination_unit_id,to_site,to_warehouse,item_id,uom,qty,'TRANSFER_IN',id,id,date FROM stock_transfers
            UNION ALL SELECT business_unit_id,site,warehouse,item_id,uom,qty,type,id,id,date FROM stock_adjustments WHERE status = 'APPROVED'");

        DB::statement("CREATE VIEW closing_entries AS
            SELECT business_unit_id, date AS entry_date, 'AR_INVOICE' AS kind, id AS document_id, 'AR' AS debit, 'SALES_GROSS' AS credit, total_amount AS amount FROM sales_invoices
            UNION ALL SELECT business_unit_id,date,'AR_CREDIT_NOTE',id,'SALES_GROSS','AR',total_amount FROM sales_credit_notes
            UNION ALL SELECT business_unit_id,date,'AR_RECEIPT',id,'CASH','AR',amount FROM payment_receipts
            UNION ALL SELECT business_unit_id,invoice_date,'AP_INVOICE',id,'PURCHASES_GROSS','AP',total_amount FROM vendor_invoices
            UNION ALL SELECT business_unit_id,payment_date,'AP_PAYMENT',id,'AP','CASH',amount FROM payments");
    }
};
