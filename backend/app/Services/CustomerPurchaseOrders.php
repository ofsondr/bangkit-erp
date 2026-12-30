<?php

namespace App\Services;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CustomerPurchaseOrders
{
    public function receive(object $unit, int $actor, array $data): object
    {
        try {
            return DB::transaction(function () use ($unit, $actor, $data) {
                $this->customer($unit, $data['customer_id']);
                $itemIds = collect($data['items'])->pluck('item_id')->unique()->values();
                $sellableCount = DB::table('items')
                    ->whereIn('id', $itemIds)
                    ->where('is_active', true)
                    ->where('item_type', ItemClassification::SALES_GOODS)
                    ->where('is_sellable', true)
                    ->count();
                if ($sellableCount !== $itemIds->count()) {
                    throw ValidationException::withMessages([
                        'items' => 'Hanya item berklasifikasi Barang Jualan yang aktif yang dapat dipilih pada PO pelanggan.',
                    ]);
                }
                $total = $tax = BigDecimal::zero();
                $items = [];
                foreach ($data['items'] as $line) {
                    $line['subtotal'] = (string) BigDecimal::of((string) $line['qty'])->multipliedBy((string) $line['unit_price'])->toScale(2, RoundingMode::HalfUp);
                    $line = IndonesianVat::line($line);
                    $tax = $tax->plus($line['tax_amount']);
                    $total = $total->plus($line['subtotal'])->plus($line['tax_amount']);
                    $items[] = $line;
                }
                abort_if($total->isGreaterThan('9999999999999.99') || $total->isZero(), 422, 'Total PO di luar batas.');
                $id = DB::table('customer_purchase_orders')->insertGetId([
                    ...$data, 'po_number' => strtoupper(trim($data['po_number'])), 'business_unit_id' => $unit->id, 'created_by' => $actor,
                    'attachment' => isset($data['attachment']) ? json_encode($data['attachment'], JSON_THROW_ON_ERROR) : null,
                    'items' => json_encode($items, JSON_THROW_ON_ERROR), 'total_amount' => (string) $total, 'tax_amount' => (string) $tax,
                    'status' => 'DITERIMA', 'created_at' => now(), 'updated_at' => now(),
                ]);
                $this->event($id, $actor, 'DITERIMA');

                return DB::table('customer_purchase_orders')->find($id);
            });
        } catch (UniqueConstraintViolationException $e) {
            throw ValidationException::withMessages(['po_number' => 'Nomor PO sudah digunakan pelanggan ini.']);
        }
    }

    private function customer(object $unit, int $id): object
    {
        $customer = DB::table('customers')->where('business_unit_id', $unit->id)->where('is_active', true)->where('is_internal', false)->find($id);
        abort_unless($customer, 404);

        return $customer;
    }

    private function event(int $id, int $actor, string $status, ?string $reason = null): void
    {
        DB::table('customer_po_events')->insert(['customer_purchase_order_id' => $id, 'user_id' => $actor, 'status' => $status, 'reason' => $reason, 'created_at' => now()]);
    }

    public function transition(object $unit, int $actor, int $id, string $action, ?string $reason): object
    {
        return DB::transaction(function () use ($unit, $actor, $id, $action, $reason) {
            $query = DB::table('customer_purchase_orders')->where('business_unit_id', $unit->id)->where('id', $id);
            $po = (clone $query)->lockForUpdate()->firstOrFail();
            $orders = DB::table('sales_orders')->where('business_unit_id', $unit->id)->where('customer_purchase_order_id', $id);
            if ($action === 'convert' && $po->status === 'TERKONVERSI') {
                return $orders->firstOrFail();
            }
            abort_unless(in_array($po->status, ['DITERIMA', 'VALIDASI'], true), 409);
            abort_if($action === 'convert' && $po->status !== 'VALIDASI', 409, 'Validasi PO pelanggan sebelum membuat Sales Order.');
            $items = json_decode($po->items, true, flags: JSON_THROW_ON_ERROR);
            if ($action !== 'reject') {
                $this->customer($unit, $po->customer_id);
                $this->checkAvailability($po, $items);
            }
            $status = match ($action) {
                'validate' => 'VALIDASI', 'reject' => 'DITOLAK', 'convert' => 'TERKONVERSI',
            };
            if ($action === 'convert') {
                $date = today()->toDateString();
                PeriodClosing::assertOpen((int) $unit->id, $date);
                $orderId = DB::table('sales_orders')->insertGetId([
                    'customer_purchase_order_id' => $id, 'business_unit_id' => $unit->id, 'customer_id' => $po->customer_id,
                    'created_by' => $actor, 'number' => app(DocumentNumbering::class)->next($unit, 'SO', $date), 'date' => $date,
                    'tax_amount' => $po->tax_amount, 'total_amount' => $po->total_amount, 'created_at' => now(), 'updated_at' => now(),
                ]);
                foreach ($items as $line) {
                    DB::table('sales_order_items')->insert([...$line, 'sales_order_id' => $orderId, 'business_unit_id' => $unit->id, 'created_at' => now(), 'updated_at' => now()]);
                }
            }
            if ($po->status !== $status) {
                $query->update(['status' => $status, 'updated_at' => now()]);
                $this->event($id, $actor, $status, $reason);
                DB::table('audit_logs')->insert([
                    'user_id' => $actor,
                    'business_unit_id' => $unit->id,
                    'auditable_type' => 'CustomerPurchaseOrder',
                    'auditable_id' => $id,
                    'action' => $status,
                    'old_values' => json_encode(['status' => $po->status], JSON_THROW_ON_ERROR),
                    'new_values' => json_encode(['status' => $status, 'reason' => $reason], JSON_THROW_ON_ERROR),
                    'created_at' => now(),
                ]);
            }

            return $action === 'convert' ? $orders->firstOrFail() : $query->firstOrFail();
        }, 3);
    }

    private function checkAvailability(object $po, array $items): void
    {
        $overdue = DB::table('sales_invoices as i')->join('shipments as s', 's.id', '=', 'i.shipment_id')
            ->join('sales_orders as o', 'o.id', '=', 's.sales_order_id')->where('i.business_unit_id', $po->business_unit_id)
            ->where('o.customer_id', $po->customer_id)->where('i.due_date', '<', today()->toDateString())
            ->whereRaw('(i.total_amount - COALESCE(i.credit_note_amount, 0) - i.paid_amount) > 0')->exists();
        abort_if($overdue, 422, 'Pelanggan memiliki tagihan jatuh tempo.');
        $requested = [];
        foreach ($items as $line) {
            abort_unless(
                DB::table('items')
                    ->where('is_active', true)
                    ->where('item_type', ItemClassification::SALES_GOODS)
                    ->where('is_sellable', true)
                    ->where('id', $line['item_id'])
                    ->exists() && BigDecimal::of((string) $line['unit_price'])->isPositive(),
                422,
                'Item bukan Barang Jualan yang aktif atau harga tidak valid.'
            );
            $key = $line['item_id'].'/'.strtolower($line['uom']);
            $requested[$key] = ($requested[$key] ?? BigDecimal::zero())->plus((string) $line['qty']);
            $stock = InventoryGuard::unitAvailableQty((int) $po->business_unit_id, (int) $line['item_id'], (string) $line['uom']);
            abort_if($requested[$key]->isGreaterThan($stock), 422, 'Stok tersedia tidak mencukupi.');
        }
    }
}
