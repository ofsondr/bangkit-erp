<?php

namespace App\Services;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Sales
{
    public function __construct(private DocumentNumbering $numbers) {}

    public function post(object $unit, int $actor, string $action, array $data, ?int $id = null): object
    {
        return DB::transaction(function () use ($unit, $actor, $action, $data, $id) {
            $scoped = fn (string $table) => DB::table($table)->where('business_unit_id', $unit->id);
            if ($action === 'customer') {
                $isInternal = (bool) ($data['is_internal'] ?? false);
                $linkedUnitId = $isInternal && ! empty($data['linked_business_unit_id']) ? (int) $data['linked_business_unit_id'] : null;
                $code = isset($data['code']) && trim((string) $data['code']) !== '' ? strtoupper(trim((string) $data['code'])) : null;
                if ($linkedUnitId !== null) {
                    abort_if($linkedUnitId === (int) $unit->id, 422, 'PT terkait tidak boleh sama dengan unit bisnis aktif.');
                    abort_if($scoped('customers')->where('linked_business_unit_id', $linkedUnitId)->exists(), 422, 'Pelanggan internal untuk PT terkait ini sudah terdaftar.');
                }
                if ($code !== null) {
                    abort_if($scoped('customers')->where('code', $code)->exists(), 422, 'Kode pelanggan sudah digunakan pada unit bisnis ini.');
                }
                $id = DB::table('customers')->insertGetId([
                    'business_unit_id' => $unit->id,
                    'code' => $code,
                    'name' => trim($data['name']),
                    'npwp' => isset($data['npwp']) && trim((string) $data['npwp']) !== '' ? trim((string) $data['npwp']) : null,
                    'is_pkp' => (bool) ($data['is_pkp'] ?? false),
                    'default_tax_code' => $data['default_tax_code'] ?? null,
                    'phone' => isset($data['phone']) && trim((string) $data['phone']) !== '' ? trim((string) $data['phone']) : null,
                    'address' => isset($data['address']) && trim((string) $data['address']) !== '' ? trim((string) $data['address']) : null,
                    'is_internal' => $isInternal,
                    'linked_business_unit_id' => $linkedUnitId,
                    'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);

                return $scoped('customers')->find($id);
            }
            $date = $data['date'];
            PeriodClosing::assertOpen($unit->id, $date, $data['tax_invoice_date'] ?? $date);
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
                    DB::table('customers')->upsert([[
                        ...$key,
                        'code' => 'INT-'.$buyer->code,
                        'name' => $buyer->name,
                        'npwp' => $buyer->npwp,
                        'is_pkp' => (bool) ($buyer->is_pkp ?? false),
                        'default_tax_code' => $buyer->default_tax_code ?? null,
                        'address' => $buyer->address,
                        'is_internal' => true,
                        'is_active' => true,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]], array_keys($key), ['name', 'npwp', 'is_pkp', 'default_tax_code', 'address', 'is_internal']);
                    $customer = DB::table('customers')->where($key)->value('id');
                    $lines = DB::table('purchase_order_items')->where('purchase_order_id', $id)->get(['item_id', 'qty', 'uom', 'unit_price', 'subtotal', 'tax_code', 'dpp', 'tax_amount', 'tax_reason'])->map(fn ($line) => (array) $line);
                    $source = $id;
                    $tax = BigDecimal::of((string) $po->tax_amount);
                } else {
                    $customer = $data['customer_id'];
                    abort_unless($scoped('customers')->where('is_internal', false)->whereNull('linked_business_unit_id')->where('is_active', true)->find($customer), 404);
                    $itemIds = collect($data['items'])->pluck('item_id')->unique()->values();
                    $sellableCount = DB::table('items')
                        ->whereIn('id', $itemIds)
                        ->where('is_active', true)
                        ->where('item_type', ItemClassification::SALES_GOODS)
                        ->where('is_sellable', true)
                        ->count();
                    if ($sellableCount !== $itemIds->count()) {
                        throw ValidationException::withMessages([
                            'items' => 'Hanya item berklasifikasi Barang Jualan yang aktif yang dapat dipilih pada Sales Order pelanggan.',
                        ]);
                    }
                    $lines = collect($data['items'])->map(function ($line) {
                        $line['subtotal'] = (string) BigDecimal::of((string) $line['qty'])->multipliedBy((string) $line['unit_price'])->toScale(2, RoundingMode::HalfUp);

                        return IndonesianVat::line($line);
                    });
                }
                if ($source === null) {
                    foreach ($lines as $line) {
                        $tax = $tax->plus($line['tax_amount']);
                    }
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
                $reserve = $action === 'reserve';
                $shipment = in_array($action, ['ship', 'reserve', 'release'], true);
                $parent = $scoped($shipment ? 'sales_orders' : 'shipments')->lockForUpdate()->find($id);
                abort_unless($parent, 404);
                $holds = $scoped('stock_reservations')->where('sales_order_id', $id);
                if ($action === 'release') {
                    $holds->delete();

                    return $parent;
                }
                $table = $shipment ? 'shipments' : 'sales_invoices';
                $key = $shipment ? 'sales_order_id' : 'shipment_id';
                abort_if($date < $parent->date || $scoped($table)->where($key, $id)->exists(), 422, 'Check document date or existing document.');
                $fields = [$key => $id];
                if ($shipment) {
                    $fields['site'] = $data['site'] ?? 'MAIN';
                    $fields['warehouse'] = $data['warehouse'] ?? 'MAIN';
                    if ($holds->exists()) {
                        abort_if($holds->where(function ($query) use ($fields) {
                            $query->where('site', '!=', $fields['site'])->orWhere('warehouse', '!=', $fields['warehouse']);
                        })->exists(), 422, 'Release the reservation before changing warehouse.');
                        if ($reserve) {
                            return $parent;
                        }
                        $scoped('stock_reservations')->where('sales_order_id', $id)->delete();
                    }
                    $required = $scoped('sales_order_items')->where('sales_order_id', $id)
                        ->groupBy('item_id', 'uom')->selectRaw('item_id, uom, SUM(qty) AS required_qty')->get();
                    foreach ($required as $line) {
                        $balance = WarehouseStock::available($unit->id, $fields['site'], $fields['warehouse'], $line->item_id, $line->uom);
                        if (bccomp((string) $balance, (string) $line->required_qty, 2) < 0) {
                            throw ValidationException::withMessages(['warehouse' => 'Stok gudang pengirim tidak mencukupi.']);
                        }
                        if ($reserve) {
                            DB::table('stock_reservations')->insert([
                                'business_unit_id' => $unit->id, 'sales_order_id' => $id,
                                'site' => $fields['site'], 'warehouse' => $fields['warehouse'],
                                'item_id' => $line->item_id, 'uom' => $line->uom, 'qty' => $line->required_qty,
                            ]);
                        }
                    }
                    if ($reserve) {
                        return $parent;
                    }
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
                    $lines = DB::table('sales_order_items')->where('sales_order_id', $parent->sales_order_id)->orderBy('id')->get();
                    $overrides = collect($data['tax_overrides'] ?? [])->keyBy('sales_order_item_id');
                    abort_if($overrides->keys()->diff($lines->pluck('id'))->isNotEmpty(), 422, 'Tax override must belong to this sale.');
                    abort_if($overrides->isNotEmpty() && $lines->contains(fn ($line) => $line->tax_code === null), 422, 'Unclassified legacy sale.');
                    if ($lines->isNotEmpty() && $lines->every(fn ($line) => $line->tax_code !== null)) {
                        $parts = [];
                        $net = '0.00';
                        foreach ($lines as $line) {
                            $part = (array) $line;
                            if ($override = $overrides->get($line->id)) {
                                $part['tax_reason'] = $override['tax_reason'];
                                $part = IndonesianVat::amounts($part, $override['tax_code']);
                            }
                            $parts[] = $part;
                            $net = bcadd($net, (string) $line->subtotal, 2);
                        }
                        $fields += IndonesianVat::invoiceFields($parts);
                        $fields['total_amount'] = bcadd($net, $fields['tax_amount'], 2);
                        abort_if(bccomp($fields['total_amount'], '9999999999999.99', 2) > 0, 422, 'Invoice exceeds supported range.');
                    }
                    $fields['tax_invoice_number'] = $data['tax_invoice_number'] ?? null;
                    $fields['tax_invoice_date'] = $data['tax_invoice_date'] ?? null;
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
