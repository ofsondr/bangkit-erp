<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\Procurement;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ProcureToPayTest extends TestCase
{
    use RefreshDatabase;

    private array $units;

    private int $vendor;

    private int $internalVendor;

    private int $item;

    private int $term;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['PTA' => 'FARM', 'PTB' => 'RPA', 'PTD' => 'DISTRIBUTION'] as $code => $type) {
            $this->units[$code] = DB::table('business_units')->insertGetId([
                'code' => $code, 'name' => $code, 'type' => $type,
                'po_number_format' => $code === 'PTD' ? 'D/{year}/{seq}' : '{seq}/PO/{roman_month}/{year}',
                'seq_reset_period' => $code === 'PTD' ? 'YEARLY' : 'MONTHLY',
            ]);
        }

        $this->vendor = DB::table('vendors')->insertGetId(['code' => 'EXT', 'name' => 'Vendor Pakan']);
        $this->internalVendor = DB::table('vendors')->insertGetId([
            'code' => 'INT', 'name' => 'PT B', 'is_internal' => true, 'linked_business_unit_id' => $this->units['PTB'],
        ]);
        $this->item = DB::table('items')->insertGetId([
            'sku' => 'P01', 'name' => 'Pakan', 'category' => 'FEED', 'default_uom' => 'Sak',
        ]);
        $this->term = DB::table('payment_terms')->insertGetId(['name' => 'Net 30', 'days' => 30]);
    }

    public function test_receiving_a_service_completes_the_po_without_creating_stock(): void
    {
        $unit = DB::table('business_units')->find($this->units['PTA']);
        $actor = $this->account('ADMIN_UNIT', 'PTA');
        DB::table('items')->where('id', $this->item)->update(['item_type' => 'SERVICE']);
        $service = app(Procurement::class);
        $id = $service->createOrder($unit, $actor, $this->orderPayload());
        DB::table('purchase_orders')->where('id', $id)->update(['status' => 'APPROVED']);
        $line = DB::table('purchase_order_items')->where('purchase_order_id', $id)->value('id');
        $receipt = $service->receive($unit, $actor, $id, ['received_date' => '2026-12-21', 'items' => [
            ['purchase_order_item_id' => $line, 'qty_received' => '2.00'],
        ]]);
        $this->assertDatabaseHas('purchase_orders', ['id' => $id, 'status' => 'RECEIVED']);
        $this->assertDatabaseHas('goods_receipt_items', ['goods_receipt_id' => $receipt, 'affects_inventory' => false]);
        DB::table('items')->where('id', $this->item)->update(['item_type' => 'OTHER']);
        $this->assertDatabaseMissing('stock_movements', ['kind' => 'PO_RECEIPT', 'document_id' => $receipt]);
    }

    public function test_tax_defaults_overrides_and_partial_invoice_rounding(): void
    {
        $unit = DB::table('business_units')->find($this->units['PTA']);
        $actor = $this->account('ADMIN_UNIT', 'PTA');
        $service = app(Procurement::class);
        $payload = ['vendor_id' => $this->vendor, 'payment_term_id' => $this->term,
            'order_date' => '2026-12-01', 'items' => [['item_id' => $this->item, 'qty' => 1,
                'uom' => 'Sak', 'unit_price' => '120', 'tax_code' => 'STANDARD']]];
        $this->actingAs($actor)->postJson('/api/v1/purchase-orders', $payload, $this->headers('PTA'))->assertUnprocessable();
        $payload['items'][0]['tax_reason'] = 'Feed supplement outside exemption';
        $id = $service->createOrder($unit, $actor, $payload);
        $this->assertDatabaseHas('purchase_order_items', ['purchase_order_id' => $id, 'dpp' => 110, 'tax_amount' => 13.2]);
        DB::table('purchase_orders')->where('id', $id)->update(['status' => 'APPROVED']);
        $lineId = DB::table('purchase_order_items')->where('purchase_order_id', $id)->value('id');
        $service->receive($unit, $actor, $id, ['received_date' => '2026-12-01',
            'items' => [['purchase_order_item_id' => $lineId, 'qty_received' => '0.50']]]);
        $this->postJson("/api/v1/purchase-orders/{$id}/invoices", [
            'invoice_number' => 'EXCESS', 'invoice_date' => '2026-12-01', 'total_amount' => '66.61',
        ], $this->headers('PTA'))->assertUnprocessable()->assertJsonValidationErrors('allocations');
        foreach (['50.00', '83.20'] as $index => $gross) {
            if ($index === 1) {
                $service->receive($unit, $actor, $id, ['received_date' => '2026-12-01',
                    'items' => [['purchase_order_item_id' => $lineId, 'qty_received' => '0.50']]]);
            }
            $service->invoice($unit, $id, ['invoice_number' => 'T'.$index, 'invoice_date' => '2026-12-01', 'total_amount' => $gross]);
        }
        $this->assertEquals(13.2, DB::table('vendor_invoices')->where('purchase_order_id', $id)->sum('tax_amount'));
        $this->assertEquals(110, DB::table('vendor_invoices')->where('purchase_order_id', $id)->sum('dpp'));

        $admin = $this->account('SUPERADMIN', 'PTA');
        $createdItem = $this->actingAs($admin)->postJson('/api/v1/admin/items', [
            'sku' => 'LUX-001',
            'name' => 'Premium Unit',
            'category' => 'OTHER',
            'tax_code' => 'LUXURY',
            'default_uom' => 'Pcs',
        ])->assertCreated()->json('data.id');
        $this->actingAs($admin)->getJson('/api/v1/admin/items')->assertOk()
            ->assertJsonFragment(['id' => $createdItem, 'tax_code' => 'LUXURY']);
        $this->actingAs($actor)->getJson('/api/v1/master-data', $this->headers('PTA'))->assertOk()
            ->assertJsonFragment(['id' => $createdItem, 'category' => 'OTHER', 'tax_code' => 'LUXURY']);
    }

    public function test_numbering_respects_unit_format_and_period_and_scopes_order_lists(): void
    {
        $adminA = $this->account('ADMIN_UNIT', 'PTA');
        $adminB = $this->account('ADMIN_UNIT', 'PTB');
        $owner = $this->account('OWNER');
        $a = $this->headers('PTA');
        $b = $this->headers('PTB');

        $this->getJson('/api/v1/purchase-orders', $a)->assertUnauthorized();
        $this->actingAs($adminA)->getJson('/api/v1/purchase-orders')->assertUnprocessable();
        $this->actingAs($adminA)->postJson('/api/v1/purchase-orders', $this->orderPayload(), $b)->assertForbidden();
        $idA = $this->actingAs($adminA)->postJson('/api/v1/purchase-orders', $this->orderPayload(), $a)->assertCreated()->json('data.id');
        $this->postJson('/api/v1/purchase-orders', $this->orderPayload(), $a)->assertCreated();
        $this->postJson('/api/v1/purchase-orders', $this->orderPayload(date: '2027-01-02'), $a)->assertCreated();
        $idB = $this->actingAs($adminB)->postJson('/api/v1/purchase-orders', $this->orderPayload(), $b)->assertCreated()->json('data.id');
        $this->assertSame([
            '0001/PO/XII/2026', '0002/PO/XII/2026', '0001/PO/I/2027', '0001/PO/XII/2026',
        ], DB::table('purchase_orders')->orderBy('id')->pluck('po_number')->all());
        $this->getJson("/api/v1/purchase-orders/{$idA}", $b)->assertNotFound();
        $this->getJson('/api/v1/purchase-orders', $b)->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $idB);
        $this->actingAs($owner)->getJson('/api/v1/purchase-orders', $a)->assertOk()->assertJsonCount(3, 'data');
        $this->getJson('/api/v1/purchase-orders?search=0002&status=DRAFT', $a)->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.po_number', '0002/PO/XII/2026');
    }

    public function test_intercompany_inbox_is_read_only_and_only_shows_issued_orders_to_the_linked_unit(): void
    {
        $adminA = $this->account('ADMIN_UNIT', 'PTA');
        $adminB = $this->account('ADMIN_UNIT', 'PTB');
        $adminD = $this->account('ADMIN_UNIT', 'PTD');
        $approvalD = $this->account('APPROVER', 'PTD');
        $a = $this->headers('PTA');
        $b = $this->headers('PTB');
        $d = $this->headers('PTD');

        $this->actingAs($adminA)->postJson('/api/v1/purchase-orders', $this->orderPayload($this->internalVendor), $a)->assertUnprocessable();
        $id = $this->actingAs($adminD)->postJson('/api/v1/purchase-orders', $this->orderPayload($this->internalVendor), $d)->assertCreated()->json('data.id');
        $this->getJson("/api/v1/purchase-orders/{$id}", $d)->assertOk()->assertJsonPath('data.po_number', 'D/2026/0001');
        $this->actingAs($adminB)->getJson('/api/v1/intercompany-inbox', $b)->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($adminD)->postJson("/api/v1/purchase-orders/{$id}/transition", ['action' => 'submit'], $d)->assertOk();
        $this->postJson("/api/v1/purchase-orders/{$id}/transition", ['action' => 'approve'], $d)->assertForbidden();
        $this->actingAs($approvalD)->postJson("/api/v1/purchase-orders/{$id}/transition", ['action' => 'approve'], $d)->assertOk();
        $this->actingAs($adminB)->getJson("/api/v1/intercompany-inbox/{$id}", $b)->assertOk()->assertJsonPath('data.id', $id);
        $this->postJson("/api/v1/purchase-orders/{$id}/transition", ['action' => 'cancel'], $b)->assertNotFound();
        $this->actingAs($adminA)->getJson("/api/v1/intercompany-inbox/{$id}", $a)->assertNotFound();
        $this->assertDatabaseHas('audit_logs', ['auditable_id' => $id, 'action' => 'APPROVED', 'user_id' => $approvalD->id]);
    }

    public function test_sales_invoice_override_and_tax_month_are_scoped_to_the_entity(): void
    {
        $headers = $this->headers('PTA');
        $this->actingAs($this->account('ADMIN_UNIT', 'PTA'));
        $customer = $this->postJson('/api/v1/customers', ['name' => 'Customer'], $headers)->assertCreated()->json('data.id');
        $date = ['date' => '2026-11-30'];
        $order = $this->postJson('/api/v1/sales-orders', $date + ['customer_id' => $customer, 'items' => [
            ['item_id' => $this->item, 'qty' => 1, 'unit_price' => 120, 'uom' => 'Sak'],
        ]], $headers)->assertCreated()->json('data.id');
        $line = DB::table('sales_order_items')->where('sales_order_id', $order)->firstOrFail();
        $this->assertSame('EXEMPT', $line->tax_code);
        $this->postJson('/api/v1/inventory/adjustments', [
            'reference' => (string) \Illuminate\Support\Str::uuid(), 'type' => 'OPENING_BALANCE', 'site' => 'MAIN',
            'warehouse' => 'MAIN', 'item_id' => $this->item, 'uom' => 'Sak', 'qty' => '1.00', 'reason' => 'Fixture saldo awal', 'date' => $date['date'],
        ], $headers)->assertCreated();
        $hold = "/api/v1/sales-orders/{$order}/reservation";
        $this->postJson($hold, $date, $headers)->assertCreated();
        $this->postJson($hold, $date, $headers)->assertCreated();
        $this->assertDatabaseCount('stock_reservations', 1);
        $competitor = $this->postJson('/api/v1/sales-orders', $date + ['customer_id' => $customer, 'items' => [
            ['item_id' => $this->item, 'qty' => 1, 'unit_price' => 120, 'uom' => 'Sak'],
        ]], $headers)->assertCreated()->json('data.id');
        $competingHold = "/api/v1/sales-orders/{$competitor}/reservation";
        $this->postJson($competingHold, $date, $headers)->assertUnprocessable();
        $this->postJson("/api/v1/sales-orders/{$competitor}/shipments", $date, $headers)->assertUnprocessable();
        $this->deleteJson($hold, $date, $headers)->assertSuccessful();
        $this->postJson($competingHold, $date, $headers)->assertCreated();
        $this->deleteJson($competingHold, $date, $headers)->assertSuccessful();
        $this->postJson($hold, $date, $headers)->assertCreated();
        $shipment = $this->postJson("/api/v1/sales-orders/{$order}/shipments", $date, $headers)->assertCreated()->json('data.id');
        $this->assertDatabaseCount('stock_reservations', 0);
        $invoice = $this->postJson("/api/v1/shipments/{$shipment}/sales-invoices", $date + [
            'due_date' => '2026-12-30', 'tax_invoice_date' => '2026-12-01', 'tax_invoice_number' => 'DEMO-1',
            'tax_overrides' => [['sales_order_item_id' => $line->id, 'tax_code' => 'LUXURY', 'tax_reason' => 'Test classification']],
        ], $headers)->assertCreated()->json('data');
        $this->assertEquals(14.4, $invoice['tax_amount']);
        $this->assertEquals(134.4, $invoice['total_amount']);
        $this->assertEquals(120, $invoice['dpp']);
        $this->getJson('/api/v1/closing/report?period=2026-12', $headers)->assertOk()->assertJsonPath('vat.net', '14.40');
        $this->getJson('/api/v1/closing/report?period=2026-11', $headers)->assertOk()->assertJsonPath('vat.net', '0.00');
    }

    public function test_external_sale_can_be_returned_in_full_before_invoicing(): void
    {
        $a = $this->headers('PTA');
        $this->actingAs($this->account('ADMIN_UNIT', 'PTA'));
        $customer = $this->postJson('/api/v1/customers', ['name' => 'Restoran'], $a)->assertCreated()->json('data.id');
        $date = ['date' => '2026-12-29'];
        $order = $this->postJson('/api/v1/sales-orders', $date + ['customer_id' => $customer, 'items' => [['item_id' => $this->item, 'qty' => '2.50', 'unit_price' => '10.03', 'uom' => 'Kg']]], $a)->assertCreated()->json('data');
        $this->assertEquals(25.08, $order['total_amount']);
        $this->postJson('/api/v1/inventory/adjustments', [
            'reference' => (string) \Illuminate\Support\Str::uuid(), 'type' => 'OPENING_BALANCE', 'site' => 'MAIN',
            'warehouse' => 'MAIN', 'item_id' => $this->item, 'uom' => 'Kg', 'qty' => '2.50', 'reason' => 'Fixture saldo awal', 'date' => $date['date'],
        ], $a)->assertCreated();
        $this->postJson("/api/v1/sales-orders/{$order['id']}/shipments", $date + ['warehouse' => 'OTHER'], $a)->assertUnprocessable()->assertJsonValidationErrors('warehouse');
        $shipment = $this->postJson("/api/v1/sales-orders/{$order['id']}/shipments", $date, $a)->assertCreated()->json('data.id');
        $return = "/api/v1/shipments/{$shipment}/returns";
        $this->postJson($return, $date + ['reason' => 'Rejected delivery'], $a)->assertCreated();
        $this->postJson($return, $date + ['reason' => 'Rejected delivery'], $a)->assertUnprocessable();
        $this->postJson("/api/v1/shipments/{$shipment}/sales-invoices", $date + ['due_date' => $date['date']], $a)->assertUnprocessable();
    }

    public function test_seller_converts_an_approved_po_once_and_collects_the_invoice(): void
    {
        $buyer = $this->account('ADMIN_UNIT', 'PTD');
        $seller = $this->account('ADMIN_UNIT', 'PTB');
        $d = $this->headers('PTD');
        $b = $this->headers('PTB');
        $date = ['date' => '2027-01-01'];
        $po = $this->actingAs($buyer)->postJson('/api/v1/purchase-orders', $this->orderPayload($this->internalVendor), $d)->assertCreated()->json('data.id');
        $convert = "/api/v1/intercompany-inbox/{$po}/sales-order";
        $this->postJson($convert, $date, $b)->assertForbidden();
        $this->postJson($convert, $date, $d)->assertNotFound();
        $this->actingAs($seller)->postJson($convert, $date, $b)->assertUnprocessable();
        $this->actingAs($buyer)->postJson("/api/v1/purchase-orders/{$po}/transition", ['action' => 'submit'], $d)->assertOk();
        $this->actingAs($this->account('APPROVER', 'PTD'))->postJson("/api/v1/purchase-orders/{$po}/transition", ['action' => 'approve'], $d)->assertOk();
        $order = $this->actingAs($seller)->postJson($convert, $date, $b)->assertCreated()->json('data.id');
        $this->postJson($convert, $date, $b)->assertCreated()->assertJsonPath('data.id', $order);
        $this->actingAs($buyer)->getJson("/api/v1/sales-orders/{$order}", $d)->assertNotFound();
        $this->actingAs($seller);
        $this->postJson('/api/v1/inventory/adjustments', [
            'reference' => (string) \Illuminate\Support\Str::uuid(), 'type' => 'OPENING_BALANCE', 'site' => 'MAIN',
            'warehouse' => 'MAIN', 'item_id' => $this->item, 'uom' => 'Sak', 'qty' => '2.00', 'reason' => 'Fixture saldo awal', 'date' => $date['date'],
        ], $b)->assertCreated();
        $ship = $this->actingAs($seller)->postJson("/api/v1/sales-orders/{$order}/shipments", $date, $b)->assertCreated()->json('data.id');
        $this->postJson("/api/v1/sales-orders/{$order}/shipments", $date, $b)->assertUnprocessable();
        $invoice = $this->postJson("/api/v1/shipments/{$ship}/sales-invoices", $date + ['due_date' => '2027-01-02'], $b)->assertCreated()->json('data');
        $receipt = "/api/v1/sales-invoices/{$invoice['id']}/receipts";
        $this->postJson($receipt, $date + ['amount' => '9999999999'], $b)->assertUnprocessable();
        $this->postJson($receipt, $date + ['amount' => $invoice['total_amount']], $b)->assertCreated();
        $this->getJson('/api/v1/dashboard/ar-aging', $b)->assertOk()->assertJsonPath('data.current', '0.00');

        $this->getJson('/api/v1/sales-orders', $b)->assertOk()
            ->assertJsonStructure(['data' => [['id', 'number', 'date', 'customer_id', 'total_amount']], 'meta' => ['current_page', 'last_page', 'per_page', 'total']])
            ->assertJsonPath('meta.total', 1);
        $detail = $this->getJson("/api/v1/sales-orders/{$order}", $b)->assertOk()
            ->assertJsonStructure(['data' => ['id', 'number', 'date', 'total_amount', 'tax_amount', 'items' => [['id', 'item_id', 'qty', 'unit_price', 'subtotal']]]])
            ->json('data');
        $this->assertIsString($detail['total_amount']);
        $this->assertIsString($detail['items'][0]['subtotal']);
        foreach (['/api/v1/customers', '/api/v1/shipments', '/api/v1/sales-returns', '/api/v1/sales-invoices', '/api/v1/payment-receipts'] as $endpoint) {
            $this->getJson($endpoint, $b)->assertOk()
                ->assertJsonStructure(['data', 'meta' => ['current_page', 'last_page', 'per_page', 'total']]);
        }
    }

    public function test_partial_receipts_and_payments_preserve_invoice_balance_and_aging(): void
    {
        $admin = $this->account('ADMIN_UNIT', 'PTA');
        $approval = $this->account('APPROVER', 'PTA');
        $owner = $this->account('OWNER');
        $a = $this->headers('PTA');

        $id = $this->actingAs($admin)->postJson('/api/v1/purchase-orders', $this->orderPayload(), $a)->assertCreated()->json('data.id');
        $this->postJson("/api/v1/purchase-orders/{$id}/transition", ['action' => 'submit'], $a)->assertOk();
        $this->actingAs($approval)->postJson("/api/v1/purchase-orders/{$id}/transition", ['action' => 'approve'], $a)->assertOk();
        $this->actingAs($admin);
        $line = $this->getJson("/api/v1/purchase-orders/{$id}", $a)->assertOk()->json('data.items.0.id');
        $invoice = $this->postJson("/api/v1/purchase-orders/{$id}/invoices", [
            'invoice_number' => 'IN-1', 'invoice_date' => '2026-12-20', 'total_amount' => '100.00',
        ], $a)->assertCreated()->json('data.id');
        $payment = ['payment_date' => '2027-01-01', 'payment_method' => 'TRANSFER', 'amount' => '30.25'];
        $this->postJson("/api/v1/invoices/{$invoice}/payments", $payment, $a)->assertUnprocessable();

        foreach (['1', '2', '1'] as $qty) {
            $response = $this->postJson("/api/v1/purchase-orders/{$id}/goods-receipts", [
                'received_date' => '2026-12-21', 'items' => [['purchase_order_item_id' => $line, 'qty_received' => $qty]],
            ], $a);
            $response->assertStatus($qty === '2' ? 422 : 201);
        }

        $this->postJson("/api/v1/invoices/{$invoice}/payments", $payment, $a)->assertCreated();
        $this->assertDatabaseHas('vendor_invoices', ['id' => $invoice, 'due_date' => '2027-01-19', 'payment_status' => 'PARTIAL']);
        $this->getJson('/api/v1/dashboard/ap-aging?flow=external')->assertForbidden();
        $this->actingAs($owner)->getJson('/api/v1/dashboard/ap-aging?flow=external')->assertOk()
            ->assertJsonPath('data.0.balance', '69.75')
            ->assertJsonPath('data.0.po_number', '0001/PO/XII/2026');
        $this->getJson('/api/v1/dashboard/ap-aging?flow=intercompany')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($admin)->postJson("/api/v1/invoices/{$invoice}/payments", [...$payment, 'amount' => '69.76'], $a)->assertUnprocessable();
        $this->postJson("/api/v1/invoices/{$invoice}/payments", [...$payment, 'amount' => '69.75'], $a)->assertCreated();
        $this->assertDatabaseHas('vendor_invoices', ['id' => $invoice, 'payment_status' => 'PAID']);
        $this->getJson("/api/v1/purchase-orders/{$id}", $a)->assertOk()
            ->assertJsonPath('data.creator_name', $admin->name)
            ->assertJsonPath('data.approver_name', $approval->name)
            ->assertJsonCount(6, 'data.audit_logs');
    }

    public function test_purchase_request_detail_and_status_filter_respect_unit_scope(): void
    {
        $adminA = $this->account('ADMIN_UNIT', 'PTA');
        $approverA = $this->account('APPROVER', 'PTA');
        $adminB = $this->account('ADMIN_UNIT', 'PTB');
        $a = $this->headers('PTA');
        $b = $this->headers('PTB');

        $prId = $this->actingAs($adminA)->postJson('/api/v1/purchase-requests', [
            'request_date' => '2026-12-20',
            'notes' => 'Kebutuhan pakan kandang 1',
            'items' => [['item_id' => $this->item, 'qty' => '50.25', 'uom' => 'Sak']],
        ], $a)->assertCreated()->json('data.id');

        $this->getJson("/api/v1/purchase-requests/{$prId}", $a)->assertOk()
            ->assertJsonPath('data.requester_name', $adminA->name)
            ->assertJsonPath('data.items.0.qty', '50.25')
            ->assertJsonPath('data.items.0.uom', 'Sak');
        $this->actingAs($adminB)->getJson("/api/v1/purchase-requests/{$prId}", $b)->assertNotFound();

        $this->actingAs($adminA)->postJson("/api/v1/purchase-requests/{$prId}/transition", ['action' => 'submit'], $a)->assertOk();
        $this->actingAs($approverA)->postJson("/api/v1/purchase-requests/{$prId}/transition", ['action' => 'approve'], $a)->assertOk();
        $this->actingAs($adminA)->getJson('/api/v1/purchase-requests?status=APPROVED&per_page=100', $a)->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $prId);
    }

    public function test_multiple_approval_steps_require_different_actors(): void
    {
        $admin = $this->account('ADMIN_UNIT', 'PTA');
        $first = $this->account('APPROVER', 'PTA');
        $second = $this->account('APPROVER', 'PTA');
        $headers = $this->headers('PTA');
        DB::table('business_units')->where('id', $this->units['PTA'])->update(['po_approval_steps' => 2]);

        $id = $this->actingAs($admin)->postJson('/api/v1/purchase-orders', $this->orderPayload(), $headers)->assertCreated()->json('data.id');
        $path = "/api/v1/purchase-orders/{$id}";
        $this->postJson($path.'/transition', ['action' => 'submit'], $headers)->assertOk();
        $this->actingAs($first)->postJson($path.'/transition', ['action' => 'approve'], $headers)->assertOk();
        $this->getJson($path, $headers)->assertOk()->assertJsonPath('data.status', 'PENDING_APPROVAL')->assertJsonPath('data.approval_count', 1);
        $this->postJson($path.'/transition', ['action' => 'approve'], $headers)->assertUnprocessable();
        $this->actingAs($second)->postJson($path.'/transition', ['action' => 'approve'], $headers)->assertOk();
        $this->getJson($path, $headers)->assertOk()->assertJsonPath('data.status', 'APPROVED')->assertJsonPath('data.approved_by', $second->id);
    }

    public function test_company_inquiry_is_public_and_validates_products(): void
    {
        $admin = $this->account('ADMIN_UNIT', 'PTA');
        $owner = $this->account('OWNER');
        $lead = ['name' => 'Pembeli', 'email' => 'customer@example.com', 'product' => 'SBB', 'message' => 'Mohon info minimum order.'];
        $this->postJson('/api/v1/leads', [...$lead, 'product' => 'UNKNOWN'])->assertUnprocessable();
        $this->postJson('/api/v1/leads', $lead)->assertCreated();
        $this->assertDatabaseHas('leads', $lead);
        $this->actingAs($admin)->getJson('/api/v1/leads')->assertForbidden();
        $this->actingAs($owner)->getJson('/api/v1/leads?product=SBB')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.email', 'customer@example.com');
    }

    public function test_global_administrators_can_manage_orders_and_view_all_business_units(): void
    {
        foreach (['SUPERADMIN', 'ADMIN'] as $role) {
            $this->actingAs($this->account($role))
                ->getJson('/api/v1/session')->assertOk()->assertJsonCount(3, 'business_units')->assertJsonPath('user.role', $role);
            $this->getJson('/api/v1/dashboard/ap-aging?flow=external')->assertOk();
            $this->getJson('/api/v1/legacy-purchase-orders')->assertOk();

            foreach (['PTA', 'PTB'] as $unit) {
                $headers = $this->headers($unit);
                $id = $this->postJson('/api/v1/purchase-orders', $this->orderPayload(), $headers)->assertCreated()->json('data.id');
                $this->postJson("/api/v1/purchase-orders/{$id}/transition", ['action' => 'submit'], $headers)->assertOk();
                $this->postJson("/api/v1/purchase-orders/{$id}/transition", ['action' => 'approve'], $headers)->assertOk();
            }
        }
    }

    private function account(string $role, ?string $unit = null): User
    {
        $user = User::factory()->create();
        $user->forceFill(['is_active' => true, 'role' => $role, 'business_unit_id' => $unit === null ? null : $this->units[$unit]])->save();

        return $user;
    }

    private function headers(string $unit): array
    {
        return ['X-Business-Unit-Id' => (string) $this->units[$unit]];
    }

    private function orderPayload(?int $vendor = null, string $date = '2026-12-20'): array
    {
        return [
            'vendor_id' => $vendor ?? $this->vendor,
            'payment_term_id' => $this->term,
            'order_date' => $date,
            'items' => [['item_id' => $this->item, 'qty' => '2.00', 'uom' => 'Sak', 'unit_price' => '50.00']],
        ];
    }
}
