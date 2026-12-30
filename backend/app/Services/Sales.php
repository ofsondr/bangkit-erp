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
            if (in_array($action, ['ship', 'sale-return'], true)) {
                DB::table('business_units')->where('id', $unit->id)->lockForUpdate()->firstOrFail();
            }

            $scoped = fn (string $table) => DB::table($table)->where('business_unit_id', $unit->id);

            if ($action === 'customer') {
                return $this->createCustomer($unit, $actor, $data, $scoped);
            }

            $date = $data['date'];
            PeriodClosing::assertOpen((int) $unit->id, $date, $data['tax_invoice_date'] ?? null);
            $now = now();
            $header = [
                'business_unit_id' => $unit->id,
                'created_by' => $actor,
                'date' => $date,
                'created_at' => $now,
                'updated_at' => $now,
            ];

            if (in_array($action, ['order', 'convert'], true)) {
                return $this->createOrder($unit, $actor, $action, $data, $id, $date, $header, $scoped);
            }

            if ($action === 'receipt') {
                return $this->createReceipt($unit, $actor, (int) $id, $data, $date, $header, $scoped);
            }

            if ($action === 'ship') {
                return $this->createShipment($unit, $actor, (int) $id, $data, $date, $header, $scoped);
            }

            if ($action === 'sale-return') {
                return $this->createReturn($unit, $actor, (int) $id, $data, $date, $header, $scoped);
            }

            return $this->createInvoice($unit, $actor, (int) $id, $data, $date, $header, $scoped);
        }, 3);
    }

    private function createCustomer(object $unit, int $actor, array $data, callable $scoped): object
    {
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

        $this->audit($unit->id, $actor, 'Customer', $id, 'CREATED', ['name' => trim($data['name'])]);

        return $scoped('customers')->find($id);
    }

    private function createOrder(object $unit, int $actor, string $action, array $data, ?int $id, string $date, array $header, callable $scoped): object
    {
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
            abort_unless(in_array($po->status, ['APPROVED', 'PARTIAL_RECEIVED', 'RECEIVED'], true) && $date >= $po->order_date, 422, 'Diperlukan PO intercompany yang disetujui bertanggal pada atau sebelum tanggal penjualan.');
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
            $lines = DB::table('purchase_order_items')->where('purchase_order_id', $id)
                ->get(['item_id', 'qty', 'uom', 'unit_price', 'subtotal', 'tax_code', 'dpp', 'tax_amount', 'tax_reason'])
                ->map(fn ($line) => (array) $line);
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
        abort_if($total->isLessThanOrEqualTo(0) || $total->isGreaterThan('9999999999999.99'), 422, 'Total Sales Order di luar batas yang didukung.');

        $newId = DB::table('sales_orders')->insertGetId([
            ...$header,
            'customer_id' => $customer,
            'purchase_order_id' => $source,
            'tax_amount' => (string) $tax,
            'total_amount' => (string) $total,
            'number' => $this->numbers->next($unit, 'SO', $date),
        ]);

        foreach ($lines as $line) {
            DB::table('sales_order_items')->insert([
                ...$line,
                'sales_order_id' => $newId,
                'business_unit_id' => $unit->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        $this->audit($unit->id, $actor, 'SalesOrder', $newId, $action === 'convert' ? 'CONVERTED_FROM_INTERCOMPANY_PO' : 'CREATED', [
            'customer_id' => $customer,
            'purchase_order_id' => $source,
            'total_amount' => (string) $total,
        ]);

        return $scoped('sales_orders')->find($newId);
    }

    private function createShipment(object $unit, int $actor, int $orderId, array $data, string $date, array $header, callable $scoped): object
    {
        $order = $scoped('sales_orders')->lockForUpdate()->find($orderId);
        abort_unless($order, 404);
        abort_if($date < $order->date, 422, 'Tanggal pengiriman tidak boleh mendahului tanggal Sales Order.');

        $site = $data['site'] ?? 'MAIN';
        $warehouse = $data['warehouse'] ?? 'MAIN';

        $orderItems = DB::table('sales_order_items as soi')
            ->join('items', 'items.id', '=', 'soi.item_id')
            ->where('soi.business_unit_id', $unit->id)
            ->where('soi.sales_order_id', $orderId)
            ->orderBy('soi.id')
            ->get(['soi.*', 'items.item_type'])
            ->keyBy('id');

        $alreadyShipped = DB::table('shipment_items')
            ->where('business_unit_id', $unit->id)
            ->whereIn('sales_order_item_id', $orderItems->keys())
            ->selectRaw('sales_order_item_id, COALESCE(SUM(qty), 0) AS qty')
            ->groupBy('sales_order_item_id')
            ->pluck('qty', 'sales_order_item_id');

        $shipLines = [];
        if (! empty($data['items'])) {
            foreach ($data['items'] as $reqLine) {
                $lineId = (int) $reqLine['sales_order_item_id'];
                $soItem = $orderItems->get($lineId);
                if (! $soItem) {
                    throw ValidationException::withMessages([
                        'items' => 'Baris item tidak ditemukan pada Sales Order ini.',
                    ]);
                }
                $qty = InventoryGuard::decimal($reqLine['qty']);
                $shipped = InventoryGuard::decimal($alreadyShipped[$lineId] ?? '0');
                $remaining = bcsub(InventoryGuard::decimal($soItem->qty), $shipped, 2);
                if (bccomp($qty, $remaining, 2) > 0) {
                    throw ValidationException::withMessages([
                        'items' => "Jumlah pengiriman melebihi sisa pesanan ({$remaining} {$soItem->uom}).",
                    ]);
                }
                $shipLines[] = [
                    'sales_order_item_id' => $lineId,
                    'item_id' => (int) $soItem->item_id,
                    'qty' => $qty,
                    'uom' => (string) $soItem->uom,
                    'affects_inventory' => $soItem->item_type !== ItemClassification::SERVICE,
                ];
            }
        } else {
            foreach ($orderItems as $soItem) {
                $shipped = InventoryGuard::decimal($alreadyShipped[$soItem->id] ?? '0');
                $remaining = bcsub(InventoryGuard::decimal($soItem->qty), $shipped, 2);
                if (bccomp($remaining, '0.00', 2) <= 0) {
                    continue;
                }
                $shipLines[] = [
                    'sales_order_item_id' => (int) $soItem->id,
                    'item_id' => (int) $soItem->item_id,
                    'qty' => $remaining,
                    'uom' => (string) $soItem->uom,
                    'affects_inventory' => $soItem->item_type !== ItemClassification::SERVICE,
                ];
            }
        }

        if ($shipLines === []) {
            throw ValidationException::withMessages([
                'sales_order' => 'Seluruh item pada Sales Order ini sudah dikirim.',
            ]);
        }

        // Aggregate required physical quantities per item & UoM before checking stock
        $physicalRequired = [];
        foreach ($shipLines as $line) {
            if (! $line['affects_inventory']) {
                continue;
            }
            $key = $line['item_id'].'::'.strtolower($line['uom']);
            if (! isset($physicalRequired[$key])) {
                $physicalRequired[$key] = ['item_id' => $line['item_id'], 'uom' => $line['uom'], 'qty' => '0.00'];
            }
            $physicalRequired[$key]['qty'] = bcadd($physicalRequired[$key]['qty'], $line['qty'], 2);
        }

        foreach ($physicalRequired as $req) {
            InventoryGuard::assertWarehouseAvailable(
                (int) $unit->id,
                $site,
                $warehouse,
                $req['item_id'],
                $req['uom'],
                $req['qty'],
                $orderId,
                'warehouse'
            );
        }

        foreach ($physicalRequired as $req) {
            InventoryGuard::consumeSalesOrderReservations(
                (int) $unit->id,
                $actor,
                $orderId,
                $site,
                $warehouse,
                $req['item_id'],
                $req['uom'],
                $req['qty']
            );
        }

        $shipmentId = DB::table('shipments')->insertGetId([
            ...$header,
            'sales_order_id' => $orderId,
            'site' => $site,
            'warehouse' => $warehouse,
            'number' => $this->numbers->next($unit, 'DO', $date),
        ]);

        $now = now();
        foreach ($shipLines as $line) {
            DB::table('shipment_items')->insert([
                'business_unit_id' => $unit->id,
                'shipment_id' => $shipmentId,
                'sales_order_item_id' => $line['sales_order_item_id'],
                'item_id' => $line['item_id'],
                'qty' => $line['qty'],
                'uom' => $line['uom'],
                'affects_inventory' => $line['affects_inventory'],
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $this->audit($unit->id, $actor, 'Shipment', $shipmentId, 'CREATED', [
            'sales_order_id' => $orderId,
            'site' => $site,
            'warehouse' => $warehouse,
            'lines_count' => count($shipLines),
        ]);

        $result = $scoped('shipments')->find($shipmentId);
        $result->items = DB::table('shipment_items')->where('shipment_id', $shipmentId)->orderBy('id')->get()->all();

        return $result;
    }

    private function createReturn(object $unit, int $actor, int $shipmentId, array $data, string $date, array $header, callable $scoped): object
    {
        $shipment = $scoped('shipments')->lockForUpdate()->find($shipmentId);
        abort_unless($shipment, 404);
        abort_if($date < $shipment->date, 422, 'Tanggal retur tidak boleh mendahului tanggal pengiriman.');

        $existingInvoice = $scoped('sales_invoices')->where('shipment_id', $shipmentId)->lockForUpdate()->first();

        $shipItems = DB::table('shipment_items as si')
            ->join('sales_order_items as soi', 'soi.id', '=', 'si.sales_order_item_id')
            ->where('si.business_unit_id', $unit->id)
            ->where('si.shipment_id', $shipmentId)
            ->orderBy('si.id')
            ->get([
                'si.id as shipment_item_id',
                'si.sales_order_item_id',
                'si.item_id',
                'si.qty as shipped_qty',
                'si.uom',
                'si.affects_inventory',
                'soi.unit_price',
                'soi.tax_code',
                'soi.tax_reason',
            ]);

        $byShipItemId = $shipItems->keyBy('shipment_item_id');
        $bySoItemId = $shipItems->keyBy('sales_order_item_id');

        $alreadyReturned = DB::table('sales_return_items')
            ->where('business_unit_id', $unit->id)
            ->whereIn('shipment_item_id', $byShipItemId->keys())
            ->selectRaw('shipment_item_id, COALESCE(SUM(qty), 0) AS qty')
            ->groupBy('shipment_item_id')
            ->pluck('qty', 'shipment_item_id');

        // Use invoice's tax_code overrides if shipment was already invoiced
        $invoiceTaxBySoItem = [];
        if ($existingInvoice && $existingInvoice->tax_lines) {
            foreach (json_decode($existingInvoice->tax_lines, true, flags: JSON_THROW_ON_ERROR) as $tl) {
                $key = $tl['sales_order_item_id'] ?? $tl['id'] ?? null;
                if ($key !== null) {
                    $invoiceTaxBySoItem[(int) $key] = $tl;
                }
            }
        }

        $returnLines = [];
        $seenShipItems = [];

        if (! empty($data['items'])) {
            foreach ($data['items'] as $reqLine) {
                $si = isset($reqLine['shipment_item_id'])
                    ? $byShipItemId->get((int) $reqLine['shipment_item_id'])
                    : $bySoItemId->get((int) ($reqLine['sales_order_item_id'] ?? 0));

                if (! $si) {
                    throw ValidationException::withMessages([
                        'items' => 'Baris item tidak ditemukan pada pengiriman ini.',
                    ]);
                }
                if (isset($seenShipItems[$si->shipment_item_id])) {
                    throw ValidationException::withMessages([
                        'items' => 'Baris pengiriman tidak boleh duplikat dalam satu retur.',
                    ]);
                }
                $seenShipItems[$si->shipment_item_id] = true;

                $qty = InventoryGuard::decimal($reqLine['qty']);
                $returned = InventoryGuard::decimal($alreadyReturned[$si->shipment_item_id] ?? '0');
                $returnable = bcsub(InventoryGuard::decimal($si->shipped_qty), $returned, 2);
                if (bccomp($qty, $returnable, 2) > 0) {
                    throw ValidationException::withMessages([
                        'items' => "Jumlah retur melebihi jumlah terkirim yang belum diretur ({$returnable} {$si->uom}).",
                    ]);
                }

                $returnLines[] = $this->buildReturnLine($si, $qty, $invoiceTaxBySoItem);
            }
        } else {
            foreach ($shipItems as $si) {
                $returned = InventoryGuard::decimal($alreadyReturned[$si->shipment_item_id] ?? '0');
                $returnable = bcsub(InventoryGuard::decimal($si->shipped_qty), $returned, 2);
                if (bccomp($returnable, '0.00', 2) <= 0) {
                    continue;
                }
                $returnLines[] = $this->buildReturnLine($si, $returnable, $invoiceTaxBySoItem);
            }
        }

        if ($returnLines === []) {
            throw ValidationException::withMessages([
                'shipment' => 'Seluruh barang pada pengiriman ini sudah diretur.',
            ]);
        }

        // If already invoiced, validate Credit Note does not push net invoice below paid_amount
        $cnSubtotal = '0.00';
        $cnDpp = '0.00';
        $cnTax = '0.00';
        $cnTotal = '0.00';
        $hasVat = true;
        foreach ($returnLines as $rl) {
            $cnSubtotal = bcadd($cnSubtotal, $rl['subtotal'], 2);
            if ($rl['tax_code'] === null) {
                $hasVat = false;
            } else {
                $cnDpp = bcadd($cnDpp, $rl['dpp'], 2);
                $cnTax = bcadd($cnTax, $rl['tax_amount'], 2);
            }
        }
        $cnTotal = bcadd($cnSubtotal, $cnTax, 2);

        if ($existingInvoice) {
            $currentCn = InventoryGuard::decimal($existingInvoice->credit_note_amount ?? '0');
            $nextCn = bcadd($currentCn, $cnTotal, 2);
            $netInvoiceTotal = bcsub(InventoryGuard::decimal($existingInvoice->total_amount), $nextCn, 2);
            $paid = InventoryGuard::decimal($existingInvoice->paid_amount);
            if (bccomp($netInvoiceTotal, $paid, 2) < 0) {
                throw ValidationException::withMessages([
                    'items' => 'Nilai retur / credit note melebihi sisa tagihan yang belum dibayar pada invoice ini.',
                ]);
            }
        }

        $returnId = DB::table('sales_returns')->insertGetId([
            ...$header,
            'shipment_id' => $shipmentId,
            'reason' => trim((string) $data['reason']),
            'number' => $this->numbers->next($unit, 'RT', $date),
        ]);

        $now = now();
        foreach ($returnLines as $rl) {
            DB::table('sales_return_items')->insert([
                ...$rl,
                'business_unit_id' => $unit->id,
                'sales_return_id' => $returnId,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $creditNote = null;
        if ($existingInvoice) {
            $taxLines = array_map(fn (array $rl): array => [
                'sales_order_item_id' => $rl['sales_order_item_id'],
                'item_id' => $rl['item_id'],
                'qty' => $rl['qty'],
                'uom' => $rl['uom'],
                'subtotal' => $rl['subtotal'],
                'tax_code' => $rl['tax_code'],
                'tax_reason' => $rl['tax_reason'],
                'dpp' => $rl['dpp'],
                'tax_amount' => $rl['tax_amount'],
            ], $returnLines);

            $creditNoteId = DB::table('sales_credit_notes')->insertGetId([
                ...$header,
                'number' => $this->numbers->next($unit, 'CN', $date),
                'sales_invoice_id' => $existingInvoice->id,
                'sales_return_id' => $returnId,
                'subtotal' => $cnSubtotal,
                'dpp' => $hasVat ? $cnDpp : null,
                'tax_amount' => $hasVat ? $cnTax : null,
                'total_amount' => $cnTotal,
                'tax_lines' => $hasVat ? json_encode($taxLines, JSON_THROW_ON_ERROR) : null,
                'reason' => trim((string) $data['reason']),
            ]);

            $nextCn = bcadd(InventoryGuard::decimal($existingInvoice->credit_note_amount ?? '0'), $cnTotal, 2);
            $scoped('sales_invoices')->where('id', $existingInvoice->id)->update([
                'credit_note_amount' => $nextCn,
                'updated_at' => $now,
            ]);

            $this->audit($unit->id, $actor, 'SalesCreditNote', $creditNoteId, 'ISSUED', [
                'sales_invoice_id' => $existingInvoice->id,
                'sales_return_id' => $returnId,
                'total_amount' => $cnTotal,
                'tax_amount' => $hasVat ? $cnTax : null,
            ]);

            $creditNote = $scoped('sales_credit_notes')->find($creditNoteId);
        }

        $this->audit($unit->id, $actor, 'SalesReturn', $returnId, 'CREATED', [
            'shipment_id' => $shipmentId,
            'lines_count' => count($returnLines),
            'credit_note_id' => $creditNote?->id,
        ]);

        $result = $scoped('sales_returns')->find($returnId);
        $result->items = DB::table('sales_return_items')->where('sales_return_id', $returnId)->orderBy('id')->get()->all();
        $result->credit_note = $creditNote;

        return $result;
    }

    private function createInvoice(object $unit, int $actor, int $shipmentId, array $data, string $date, array $header, callable $scoped): object
    {
        $shipment = $scoped('shipments')->lockForUpdate()->find($shipmentId);
        abort_unless($shipment, 404);
        abort_if($date < $shipment->date, 422, 'Tanggal invoice tidak boleh mendahului tanggal pengiriman.');
        abort_if($scoped('sales_invoices')->where('shipment_id', $shipmentId)->exists(), 422, 'Invoice untuk pengiriman ini sudah diterbitkan.');

        $shipItems = DB::table('shipment_items as si')
            ->join('sales_order_items as soi', 'soi.id', '=', 'si.sales_order_item_id')
            ->where('si.business_unit_id', $unit->id)
            ->where('si.shipment_id', $shipmentId)
            ->orderBy('si.id')
            ->get([
                'si.id as shipment_item_id',
                'si.sales_order_item_id',
                'si.item_id',
                'si.qty as shipped_qty',
                'si.uom',
                'soi.unit_price',
                'soi.tax_code',
                'soi.tax_reason',
            ]);

        $returnedByShipItem = DB::table('sales_return_items')
            ->where('business_unit_id', $unit->id)
            ->whereIn('shipment_item_id', $shipItems->pluck('shipment_item_id'))
            ->selectRaw('shipment_item_id, COALESCE(SUM(qty), 0) AS qty')
            ->groupBy('shipment_item_id')
            ->pluck('qty', 'shipment_item_id');

        $billableLines = [];
        foreach ($shipItems as $si) {
            $returned = InventoryGuard::decimal($returnedByShipItem[$si->shipment_item_id] ?? '0');
            $netQty = bcsub(InventoryGuard::decimal($si->shipped_qty), $returned, 2);
            if (bccomp($netQty, '0.00', 2) <= 0) {
                continue;
            }
            $subtotal = (string) BigDecimal::of($netQty)->multipliedBy((string) $si->unit_price)->toScale(2, RoundingMode::HalfUp);
            $billableLines[] = (object) [
                'id' => (int) $si->sales_order_item_id,
                'sales_order_item_id' => (int) $si->sales_order_item_id,
                'shipment_item_id' => (int) $si->shipment_item_id,
                'item_id' => (int) $si->item_id,
                'qty' => $netQty,
                'uom' => (string) $si->uom,
                'unit_price' => (string) $si->unit_price,
                'subtotal' => $subtotal,
                'tax_code' => $si->tax_code,
                'tax_reason' => $si->tax_reason,
            ];
        }

        if ($billableLines === []) {
            abort(422, 'Pengiriman ini sudah diretur seluruhnya sehingga tidak dapat diterbitkan invoice.');
        }

        $lineCollection = collect($billableLines);
        $overrides = collect($data['tax_overrides'] ?? [])->keyBy('sales_order_item_id');
        abort_if($overrides->keys()->diff($lineCollection->pluck('sales_order_item_id'))->isNotEmpty(), 422, 'Penyesuaian PPN harus merujuk pada baris pengiriman ini.');
        abort_if($overrides->isNotEmpty() && $lineCollection->contains(fn ($line) => $line->tax_code === null), 422, 'Penjualan lama belum memiliki klasifikasi PPN.');

        $fields = [
            'shipment_id' => $shipmentId,
            'due_date' => $data['due_date'],
            'tax_invoice_number' => $data['tax_invoice_number'] ?? null,
            'tax_invoice_date' => $data['tax_invoice_date'] ?? null,
        ];

        $net = '0.00';
        if ($lineCollection->every(fn ($line) => $line->tax_code !== null)) {
            $parts = [];
            foreach ($lineCollection as $line) {
                $part = (array) $line;
                $override = $overrides->get($line->sales_order_item_id);
                $taxCode = $override ? $override['tax_code'] : $line->tax_code;
                if ($override) {
                    $part['tax_reason'] = $override['tax_reason'];
                }
                $part = IndonesianVat::amounts($part, $taxCode);
                $parts[] = $part;
                $net = bcadd($net, (string) $line->subtotal, 2);
            }
            $fields += IndonesianVat::invoiceFields($parts);
            $fields['total_amount'] = bcadd($net, $fields['tax_amount'], 2);
        } else {
            foreach ($lineCollection as $line) {
                $net = bcadd($net, (string) $line->subtotal, 2);
            }
            $fields['total_amount'] = $net;
        }

        abort_if(bccomp($fields['total_amount'], '9999999999999.99', 2) > 0, 422, 'Total invoice melebihi batas yang didukung.');

        $invoiceId = DB::table('sales_invoices')->insertGetId([
            ...$header,
            ...$fields,
            'number' => $this->numbers->next($unit, 'AR', $date),
        ]);

        $this->audit($unit->id, $actor, 'SalesInvoice', $invoiceId, 'CREATED', [
            'shipment_id' => $shipmentId,
            'total_amount' => $fields['total_amount'],
        ]);

        return $scoped('sales_invoices')->find($invoiceId);
    }

    private function createReceipt(object $unit, int $actor, int $invoiceId, array $data, string $date, array $header, callable $scoped): object
    {
        $invoice = $scoped('sales_invoices')->lockForUpdate()->find($invoiceId);
        abort_unless($invoice, 404);
        $paid = BigDecimal::of((string) $invoice->paid_amount)->plus((string) $data['amount']);
        $netTotal = BigDecimal::of((string) $invoice->total_amount)->minus((string) ($invoice->credit_note_amount ?? '0'));
        abort_if($date < $invoice->date || $paid->isGreaterThan($netTotal), 422, 'Periksa tanggal pembayaran dan sisa tagihan bersih (setelah credit note).');

        $scoped('sales_invoices')->where('id', $invoiceId)->update([
            'paid_amount' => (string) $paid,
            'updated_at' => now(),
        ]);

        $receiptId = DB::table('payment_receipts')->insertGetId([
            ...$header,
            'sales_invoice_id' => $invoiceId,
            'amount' => $data['amount'],
            'number' => $this->numbers->next($unit, 'RC', $date),
        ]);

        $this->audit($unit->id, $actor, 'PaymentReceipt', $receiptId, 'CREATED', [
            'sales_invoice_id' => $invoiceId,
            'amount' => (string) $data['amount'],
        ]);

        return $scoped('payment_receipts')->find($receiptId);
    }

    /**
     * @param  array<int, array<string, mixed>>  $invoiceTaxBySoItem
     * @return array<string, mixed>
     */
    private function buildReturnLine(object $si, string $qty, array $invoiceTaxBySoItem): array
    {
        $subtotal = (string) BigDecimal::of($qty)->multipliedBy((string) $si->unit_price)->toScale(2, RoundingMode::HalfUp);
        $invTax = $invoiceTaxBySoItem[(int) $si->sales_order_item_id] ?? null;
        $taxCode = $invTax['tax_code'] ?? $si->tax_code;
        $taxReason = $invTax['tax_reason'] ?? $si->tax_reason;

        $line = [
            'shipment_item_id' => (int) $si->shipment_item_id,
            'sales_order_item_id' => (int) $si->sales_order_item_id,
            'item_id' => (int) $si->item_id,
            'qty' => $qty,
            'uom' => (string) $si->uom,
            'unit_price' => (string) $si->unit_price,
            'subtotal' => $subtotal,
            'tax_code' => $taxCode,
            'dpp' => null,
            'tax_amount' => null,
            'tax_reason' => $taxReason,
            'affects_inventory' => (bool) $si->affects_inventory,
        ];

        if ($taxCode !== null) {
            $calculated = IndonesianVat::amounts($line, $taxCode);
            $line['dpp'] = $calculated['dpp'];
            $line['tax_amount'] = $calculated['tax_amount'];
        }

        return $line;
    }

    private function audit(int $unitId, int $actorId, string $type, int $id, string $action, array $new): void
    {
        DB::table('audit_logs')->insert([
            'user_id' => $actorId,
            'business_unit_id' => $unitId,
            'auditable_type' => $type,
            'auditable_id' => $id,
            'action' => $action,
            'old_values' => null,
            'new_values' => json_encode($new, JSON_THROW_ON_ERROR),
            'created_at' => now(),
        ]);
    }
}
