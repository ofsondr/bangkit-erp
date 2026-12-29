<?php

namespace App\Services;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Support\Facades\DB;

class Sales
{
    public function __construct(private DocumentNumbering $numbers) {}

    public function post(object $unit, int $actor, string $action, array $data, ?int $id = null): object
    {
        return DB::transaction(function () use ($unit, $actor, $action, $data, $id) {
            $scoped = fn (string $table) => DB::table($table)->where('business_unit_id', $unit->id);
            if ($action === 'customer') {
                $id = DB::table('customers')->insertGetId(['business_unit_id' => $unit->id, 'name' => $data['name'], 'created_at' => now(), 'updated_at' => now()]);

                return $scoped('customers')->find($id);
            }
            $date = $data['date'];
            $header = ['business_unit_id' => $unit->id, 'created_by' => $actor, 'date' => $date, 'created_at' => now(), 'updated_at' => now()];
            if (in_array($action, ['order', 'convert'], true)) {
                $tax = BigDecimal::of('0');
                $source = null;
                if ($action === 'convert') {
                    $po = DB::table('purchase_orders')->where('is_intercompany', true)
                        ->whereIn('vendor_id', DB::table('vendors')->select('id')->where('is_internal', true)->where('linked_business_unit_id', $unit->id))
                        ->where('business_unit_id', '!=', $unit->id)->lockForUpdate()->find($id);
                    abort_unless($po, 404);
                    if ($existing = $scoped('sales_orders')->where('purchase_order_id', $id)->first()) {
                        return $existing;
                    }
                    abort_unless(in_array($po->status, ['APPROVED', 'PARTIAL_RECEIVED', 'RECEIVED'], true) && $date >= $po->order_date, 422, 'An approved PO dated on or before the sale is required.');
                    $buyer = DB::table('business_units')->find($po->business_unit_id);
                    $key = ['business_unit_id' => $unit->id, 'linked_business_unit_id' => $buyer->id];
                    DB::table('customers')->upsert([[...$key, 'name' => $buyer->name, 'created_at' => now(), 'updated_at' => now()]], array_keys($key), ['name']);
                    $customer = DB::table('customers')->where($key)->value('id');
                    $lines = DB::table('purchase_order_items')->where('purchase_order_id', $id)->get(['item_id', 'qty', 'uom', 'unit_price', 'subtotal'])->map(fn ($line) => (array) $line);
                    $source = $id;
                    $tax = BigDecimal::of((string) $po->tax_amount);
                } else {
                    $customer = $data['customer_id'];
                    abort_unless($scoped('customers')->whereNull('linked_business_unit_id')->find($customer), 404);
                    $lines = collect($data['items'])->map(function ($line) {
                        $line['subtotal'] = (string) BigDecimal::of((string) $line['qty'])->multipliedBy((string) $line['unit_price'])->toScale(2, RoundingMode::HalfUp);

                        return $line;
                    });
                }
                $total = $tax;
                foreach ($lines as $line) {
                    $total = $total->plus((string) $line['subtotal']);
                }
                abort_if($total->isLessThanOrEqualTo(0) || $total->isGreaterThan('9999999999999.99'), 422, 'Order total outside supported range.');
                $table = 'sales_orders';
                $fields = ['customer_id' => $customer, 'purchase_order_id' => $source, 'tax_amount' => (string) $tax, 'total_amount' => (string) $total];
                $type = 'SO';
            } elseif ($action === 'receipt') {
                $invoice = $scoped('sales_invoices')->lockForUpdate()->find($id);
                abort_unless($invoice, 404);
                $paid = BigDecimal::of((string) $invoice->paid_amount)->plus((string) $data['amount']);
                abort_if($date < $invoice->date || $paid->isGreaterThan((string) $invoice->total_amount), 422, 'Check payment date and outstanding balance.');
                $scoped('sales_invoices')->where('id', $id)->update(['paid_amount' => (string) $paid, 'updated_at' => now()]);
                $table = 'payment_receipts';
                $fields = ['sales_invoice_id' => $id, 'amount' => $data['amount']];
                $type = 'RC';
            } else {
                $shipment = $action === 'ship';
                $parent = $scoped($shipment ? 'sales_orders' : 'shipments')->lockForUpdate()->find($id);
                abort_unless($parent, 404);
                $table = $shipment ? 'shipments' : 'sales_invoices';
                $key = $shipment ? 'sales_order_id' : 'shipment_id';
                abort_if($date < $parent->date || $scoped($table)->where($key, $id)->exists(), 422, 'Check document date or existing document.');
                $fields = [$key => $id];
                if ($shipment) {
                    $fields['site'] = $data['site'] ?? 'MAIN';
                    $fields['warehouse'] = $data['warehouse'] ?? 'MAIN';
                }
                if (! $shipment) {
                    abort_if($scoped('sales_returns')->where('shipment_id', $id)->exists(), 422, 'Shipment already returned.');
                }
                if ($action === 'sale-return') {
                    $table = 'sales_returns';
                    $fields['reason'] = $data['reason'];
                } elseif (! $shipment) {
                    $fields['total_amount'] = $scoped('sales_orders')->find($parent->sales_order_id)->total_amount;
                    $fields['due_date'] = $data['due_date'];
                }
                $type = match ($action) {
                    'ship' => 'DO','sale-return' => 'RT',default => 'AR'
                };
            }
            $newId = DB::table($table)->insertGetId([...$header, ...$fields, 'number' => $this->numbers->next($unit, $type, $date)]);
            if ($table === 'sales_orders') {
                foreach ($lines as $line) {
                    DB::table('sales_order_items')->insert([...$line, 'sales_order_id' => $newId, 'business_unit_id' => $unit->id, 'created_at' => now(), 'updated_at' => now()]);
                }
            }

            return $scoped($table)->find($newId);
        }, 3);
    }
}
