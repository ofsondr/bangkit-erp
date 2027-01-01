<?php

namespace App\Services;

use App\Models\User;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Procurement
{
    public function __construct(
        private DocumentNumbering $numbering,
        private Notifications $notifications,
    ) {}

    public function orders(object $unit): Builder
    {
        return DB::table('purchase_orders')->where('business_unit_id', $unit->id);
    }

    public function createRequest(object $unit, User $user, array $data): int
    {
        return DB::transaction(function () use ($unit, $user, $data): int {
            $items = $data['items'];
            $this->assertPurchasableItems($items);
            unset($data['items']);

            $id = $this->insert('purchase_requests', [
                ...$data,
                'business_unit_id' => $unit->id,
                'pr_number' => $this->numbering->next($unit, 'PR', $data['request_date']),
                'requested_by' => $user->id,
            ]);

            foreach ($items as $item) {
                DB::table('purchase_request_items')->insert([...$item, 'purchase_request_id' => $id]);
            }

            return $id;
        }, 3);
    }

    public function transitionRequest(object $unit, int $id, string $action): void
    {
        DB::transaction(function () use ($unit, $id, $action): void {
            $query = DB::table('purchase_requests')->where('business_unit_id', $unit->id);
            $request = (clone $query)->lockForUpdate()->find($id);
            abort_unless($request, 404);

            $status = match ([$request->status, $action]) {
                ['DRAFT', 'submit'] => 'SUBMITTED',
                ['SUBMITTED', 'approve'] => 'APPROVED',
                ['SUBMITTED', 'reject'] => 'REJECTED',
                default => $this->invalid('action', 'This purchase request cannot move to that status.'),
            };

            $query->where('id', $id)->update(['status' => $status, 'updated_at' => now()]);
        }, 3);
    }

    public function createOrder(object $unit, User $user, array $data): int
    {
        return DB::transaction(function () use ($unit, $user, $data): int {
            $vendor = $this->resolveVendor($unit, (int) $data['vendor_id']);
            $this->assertPaymentTerm((int) $data['payment_term_id']);

            if (isset($data['purchase_request_id'])) {
                $request = DB::table('purchase_requests')->where('business_unit_id', $unit->id)
                    ->where('status', 'APPROVED')->lockForUpdate()->find($data['purchase_request_id']);
                if (! $request) {
                    $this->invalid('purchase_request_id', 'An approved purchase request was not found for the active business unit.');
                }

                DB::table('purchase_requests')->where('id', $request->id)->update([
                    'status' => 'CONVERTED',
                    'updated_at' => now(),
                ]);
            }

            $this->assertPurchasableItems($data['items']);
            [$items, $subtotal, $tax, $total] = $this->calculateLines($data['items']);
            unset($data['items']);

            $order = [
                ...$data,
                'business_unit_id' => $unit->id,
                'po_number' => $this->numbering->next($unit, 'PO', $data['order_date']),
                'subtotal' => $subtotal,
                'tax_amount' => $tax,
                'total_amount' => $total,
                'is_intercompany' => (bool) $vendor->is_internal,
                'status' => 'DRAFT',
                'required_approvals' => max(1, (int) $unit->po_approval_steps),
                'created_by' => $user->id,
            ];
            $id = $this->insert('purchase_orders', $order);

            foreach ($items as $item) {
                DB::table('purchase_order_items')->insert([...$item, 'purchase_order_id' => $id]);
            }

            $this->audit($unit, $user, $id, 'CREATED', null, $order);

            return $id;
        }, 3);
    }

    public function reviseOrder(object $unit, User $user, int $id, array $data, bool $resubmit = false): void
    {
        DB::transaction(function () use ($unit, $user, $id, $data, $resubmit): void {
            $order = $this->lockedOrder($unit, $id);
            if (! in_array($order->status, ['DRAFT', 'REJECTED'], true)) {
                $this->invalid('purchase_order', 'Only draft or rejected purchase orders can be revised.');
            }

            $vendor = $this->resolveVendor($unit, (int) $data['vendor_id']);
            $this->assertPaymentTerm((int) $data['payment_term_id']);
            $this->assertPurchasableItems($data['items']);

            [$items, $subtotal, $tax, $total] = $this->calculateLines($data['items']);
            unset($data['items'], $data['resubmit']);

            $nextStatus = $resubmit ? 'PENDING_APPROVAL' : 'DRAFT';
            $changes = [
                'vendor_id' => $vendor->id,
                'payment_term_id' => $data['payment_term_id'],
                'order_date' => $data['order_date'],
                'expected_delivery_date' => $data['expected_delivery_date'] ?? null,
                'legacy_po_ref' => $data['legacy_po_ref'] ?? null,
                'notes' => $data['notes'] ?? null,
                'is_intercompany' => (bool) $vendor->is_internal,
                'subtotal' => $subtotal,
                'tax_amount' => $tax,
                'total_amount' => $total,
                'status' => $nextStatus,
                'approval_count' => 0,
                'approved_by' => null,
                'approved_at' => null,
                'rejection_reason' => null,
                'updated_at' => now(),
            ];

            $this->orders($unit)->where('id', $id)->update($changes);
            DB::table('purchase_order_items')->where('purchase_order_id', $id)->delete();
            foreach ($items as $item) {
                DB::table('purchase_order_items')->insert([...$item, 'purchase_order_id' => $id]);
            }

            $this->audit($unit, $user, $id, 'REVISED', [
                'status' => $order->status,
                'total_amount' => (string) $order->total_amount,
            ], [
                'status' => $nextStatus,
                'total_amount' => $total,
            ]);

            if ($resubmit) {
                $this->audit($unit, $user, $id, 'SUBMITTED', ['status' => 'DRAFT'], ['status' => 'PENDING_APPROVAL']);
                $this->notifications->notifyOrderSubmitted($unit, $order, $user);
            }
        }, 3);
    }

    public function transitionOrder(object $unit, User $user, int $id, string $action, ?string $reason = null): void
    {
        DB::transaction(function () use ($unit, $user, $id, $action, $reason): void {
            $order = $this->lockedOrder($unit, $id);
            if ($action === 'approve' && $order->status === 'PENDING_APPROVAL') {
                $this->approve($unit, $user, $order);

                return;
            }

            $status = match ([$order->status, $action]) {
                ['DRAFT', 'submit'] => 'PENDING_APPROVAL',
                ['PENDING_APPROVAL', 'reject'] => 'REJECTED',
                ['DRAFT', 'cancel'], ['PENDING_APPROVAL', 'cancel'], ['REJECTED', 'cancel'] => 'CANCELLED',
                default => $this->invalid('action', 'This purchase order cannot move to that status.'),
            };

            $extra = [];
            if ($action === 'reject') {
                $trimmed = trim((string) $reason);
                if ($trimmed === '') {
                    $this->invalid('reason', 'Enter a rejection reason before rejecting this purchase order.');
                }
                $extra['rejection_reason'] = $trimmed;
                $extra['approval_count'] = 0;
            } elseif ($action === 'submit') {
                $extra['rejection_reason'] = null;
            }

            $this->updateStatus($unit, $user, $order, $status, $action === 'submit' ? 'SUBMITTED' : $status, $extra);

            if ($action === 'submit') {
                $this->notifications->notifyOrderSubmitted($unit, $order, $user);
            } elseif ($action === 'reject') {
                $this->notifications->notifyOrderDecision($unit, $order, 'REJECTED', $extra['rejection_reason'], $user);
            }
        }, 3);
    }

    public function receive(object $unit, User $user, int $orderId, array $data): int
    {
        return DB::transaction(function () use ($unit, $user, $orderId, $data): int {
            PeriodClosing::assertOpen($unit->id, $data['received_date']);
            $order = $this->lockedOrder($unit, $orderId);
            if (! in_array($order->status, ['APPROVED', 'PARTIAL_RECEIVED'], true)) {
                $this->invalid('purchase_order', 'Goods cannot be received for this purchase order yet.');
            }

            $items = $this->orderItems($orderId);
            $received = array_column($items, 'qty_received', 'id');
            $orderItems = array_column($items, null, 'id');
            $lines = $data['items'];
            unset($data['items']);

            foreach ($lines as &$line) {
                $pendingItem = $orderItems[$line['purchase_order_item_id']] ?? null;
                if (! $pendingItem) {
                    $this->invalid('items', 'An item was not found on this purchase order.');
                }

                $itemId = $pendingItem->id;
                $received[$itemId] = bcadd($received[$itemId], (string) $line['qty_received'], 2);
                if (bccomp($received[$itemId], $pendingItem->qty, 2) > 0) {
                    $this->invalid('items', 'The received quantity exceeds the order quantity.');
                }
                $line['uom'] = $pendingItem->uom;
                $line['affects_inventory'] = $pendingItem->item_type !== ItemClassification::SERVICE;
            }
            unset($line);

            $receiptId = $this->insert('goods_receipts', [
                ...$data,
                'business_unit_id' => $unit->id,
                'purchase_order_id' => $orderId,
                'gr_number' => $this->numbering->next($unit, 'GR', $data['received_date']),
                'received_by' => $user->id,
            ]);

            foreach ($lines as $line) {
                DB::table('goods_receipt_items')->insert([...$line, 'goods_receipt_id' => $receiptId]);
            }

            $complete = collect($items)->every(fn (object $item) => bccomp($item->qty, $received[$item->id], 2) === 0);
            $status = $complete ? 'RECEIVED' : 'PARTIAL_RECEIVED';
            if ($status !== $order->status) {
                $this->updateStatus($unit, $user, $order, $status, $status);
            }

            return $receiptId;
        }, 3);
    }

    public function invoice(object $unit, int $orderId, array $data, bool $matchReceipts = false): int
    {
        return DB::transaction(function () use ($unit, $orderId, $data, $matchReceipts): int {
            PeriodClosing::assertOpen($unit->id, $data['invoice_date'], $data['tax_invoice_date'] ?? $data['invoice_date']);
            $order = $this->lockedOrder($unit, $orderId);
            if (! in_array($order->status, ['APPROVED', 'PARTIAL_RECEIVED', 'RECEIVED'], true)) {
                $this->invalid('purchase_order', 'The purchase order must be approved before an invoice can be recorded.');
            }

            $invoices = DB::table('vendor_invoices')->where('business_unit_id', $unit->id);
            if ((clone $invoices)->where('vendor_id', $order->vendor_id)->where('invoice_number', $data['invoice_number'])->exists()) {
                $this->invalid('invoice_number', 'This invoice number has already been recorded for the vendor.');
            }
            $billed = (clone $invoices)->where('purchase_order_id', $orderId)->sum('total_amount');
            if (bccomp(bcadd((string) $billed, (string) $data['total_amount'], 2), (string) $order->total_amount, 2) > 0) {
                $this->invalid('total_amount', 'The invoice amount exceeds the remaining purchase order amount.');
            }

            $lines = collect($this->orderItems($orderId));
            $allocations = collect($data['allocations'] ?? [])->keyBy('purchase_order_item_id');
            unset($data['allocations']);
            if ($lines->isNotEmpty() && $lines->every(fn ($line) => $line->tax_code !== null)) {
                $prior = [];
                foreach ((clone $invoices)->where('purchase_order_id', $orderId)->pluck('tax_lines') as $snapshot) {
                    foreach (json_decode($snapshot, true, flags: JSON_THROW_ON_ERROR) as $part) {
                        $key = $part['purchase_order_item_id'];
                        $prior[$key] = bcadd($prior[$key] ?? '0', (string) $part['gross'], 2);
                    }
                }
                $full = bccomp(bcadd((string) $billed, (string) $data['total_amount'], 2), (string) $order->total_amount, 2) === 0;
                if (! $full && $lines->count() > 1 && $allocations->isEmpty()) {
                    $this->invalid('allocations', 'Specify billed gross amounts per PO line for a partial mixed invoice.');
                }
                $parts = [];
                $sum = '0';
                foreach ($lines as $line) {
                    $gross = bcadd((string) $line->subtotal, (string) $line->tax_amount, 2);
                    $before = $prior[$line->id] ?? '0';
                    $amount = $allocations->isNotEmpty() ? ($allocations->get($line->id)['gross'] ?? '0')
                        : ($full ? bcsub($gross, $before, 2) : $data['total_amount']);
                    if (bccomp((string) $amount, '0', 2) === 0) {
                        continue;
                    }
                    $after = bcadd($before, (string) $amount, 2);
                    if (bccomp($after, $gross, 2) > 0) {
                        $this->invalid('allocations', 'Billed amount exceeds the remaining PO line.');
                    }
                    if ($matchReceipts && $order->status === 'PARTIAL_RECEIVED') {
                        $receivedGross = BigDecimal::of($gross)->multipliedBy($line->qty_received)
                            ->dividedBy($line->qty, 2, RoundingMode::HalfUp);
                        if ($receivedGross->isLessThan($after)) {
                            $this->invalid('allocations', 'Jumlah tagihan kumulatif melebihi nilai penerimaan baris PO.');
                        }
                    }
                    $share = static fn ($value, $position) => bcdiv(bcadd(bcmul((string) $value, $position, 4), bcmul($gross, '0.005', 5), 5), $gross, 2);
                    $part = ['purchase_order_item_id' => $line->id, 'item_id' => $line->item_id,
                        'tax_code' => $line->tax_code, 'tax_reason' => $line->tax_reason, 'gross' => (string) $amount,
                        'tax_amount' => bcsub($share($line->tax_amount, $after), $share($line->tax_amount, $before), 2),
                        'dpp' => bcsub($share($line->dpp, $after), $share($line->dpp, $before), 2)];
                    $allocation = $allocations->get($line->id);
                    if (isset($allocation['tax_code'])) {
                        $part['subtotal'] = $allocation['subtotal'];
                        $part['tax_reason'] = $allocation['tax_reason'];
                        $part = IndonesianVat::amounts($part, $allocation['tax_code']);
                        if (bccomp(bcadd((string) $part['subtotal'], $part['tax_amount'], 2), (string) $amount, 2) !== 0) {
                            $this->invalid('allocations', 'Tax override must reconcile to the billed gross amount.');
                        }
                    }
                    $parts[] = $part;
                    $sum = bcadd($sum, (string) $amount, 2);
                }
                if (bccomp($sum, (string) $data['total_amount'], 2) !== 0 || $allocations->keys()->diff($lines->pluck('id'))->isNotEmpty()) {
                    $this->invalid('allocations', 'Allocation must match this purchase order and the invoice total.');
                }
                $data += IndonesianVat::invoiceFields($parts);
            }

            $days = DB::table('payment_terms')->where('id', $order->payment_term_id)->value('days');

            return $this->insert('vendor_invoices', [
                ...$data,
                'business_unit_id' => $unit->id,
                'purchase_order_id' => $orderId,
                'vendor_id' => $order->vendor_id,
                'is_intercompany' => (bool) $order->is_intercompany,
                'due_date' => CarbonImmutable::parse($data['invoice_date'])->addDays($days)->toDateString(),
            ]);
        }, 3);
    }

    public function pay(object $unit, User $user, int $invoiceId, array $data): int
    {
        return DB::transaction(function () use ($unit, $user, $invoiceId, $data): int {
            PeriodClosing::assertOpen($unit->id, $data['payment_date']);
            $query = DB::table('vendor_invoices')->where('business_unit_id', $unit->id);
            $invoice = (clone $query)->lockForUpdate()->find($invoiceId);
            abort_unless($invoice, 404);

            $order = $this->lockedOrder($unit, $invoice->purchase_order_id);
            $isAdvance = (bool) ($data['is_advance'] ?? false);
            $termDays = (int) DB::table('payment_terms')->where('id', $order->payment_term_id)->value('days');
            $allowPreReceipt = in_array($order->status, ['APPROVED', 'PARTIAL_RECEIVED'], true)
                && ($termDays === 0 || $isAdvance);

            if ($order->status !== 'RECEIVED' && ! $allowPreReceipt) {
                $this->invalid(
                    'purchase_order',
                    'All goods must be received before payment, unless using Cash/COD terms or recording an Advance Payment (DP).'
                );
            }

            $paid = bcadd((string) $invoice->paid_amount, (string) $data['amount'], 2);
            $comparison = bccomp($paid, (string) $invoice->total_amount, 2);
            if ($comparison > 0) {
                $this->invalid('amount', 'The payment exceeds the outstanding invoice balance.');
            }

            $id = $this->insert('payments', [
                ...$data,
                'is_advance' => $order->status !== 'RECEIVED' ? true : $isAdvance,
                'business_unit_id' => $unit->id,
                'vendor_invoice_id' => $invoiceId,
                'created_by' => $user->id,
            ]);
            $query->where('id', $invoiceId)->update([
                'paid_amount' => $paid,
                'payment_status' => $comparison === 0 ? 'PAID' : 'PARTIAL',
                'updated_at' => now(),
            ]);

            if ($order->status !== 'RECEIVED') {
                $this->audit($unit, $user, $order->id, 'ADVANCE_PAYMENT', null, [
                    'invoice_id' => $invoiceId,
                    'payment_id' => $id,
                    'amount' => (string) $data['amount'],
                    'order_status' => $order->status,
                ]);
            }

            return $id;
        }, 3);
    }

    public function orderItems(int $id): array
    {
        $received = DB::table('goods_receipt_items')->selectRaw('purchase_order_item_id, SUM(qty_received) as qty_received')
            ->groupBy('purchase_order_item_id');

        return DB::table('purchase_order_items as line')
            ->join('items', 'items.id', '=', 'line.item_id')
            ->leftJoinSub($received, 'received', 'received.purchase_order_item_id', '=', 'line.id')
            ->where('line.purchase_order_id', $id)->orderBy('line.id')
            ->select('line.*', 'items.name as item_name', 'items.item_type')
            ->selectRaw('COALESCE(received.qty_received, 0) as qty_received')->get()
            ->each(function (object $line): void {
                $line->qty = (string) $line->qty;
                $line->qty_received = (string) $line->qty_received;
                $line->unit_price = (string) $line->unit_price;
                $line->subtotal = (string) $line->subtotal;
                if ($line->dpp !== null) {
                    $line->dpp = (string) $line->dpp;
                }
                if ($line->tax_amount !== null) {
                    $line->tax_amount = (string) $line->tax_amount;
                }
            })->all();
    }

    private function resolveVendor(object $unit, int $vendorId): object
    {
        $vendor = DB::table('vendors')->where('is_active', true)->find($vendorId);
        if (! $vendor || ($vendor->is_internal && (
            $unit->type !== 'DISTRIBUTION'
            || ! DB::table('business_units')->where('is_active', true)->whereIn('type', ['FARM', 'RPA'])->find($vendor->linked_business_unit_id)
        ))) {
            $this->invalid('vendor_id', 'This vendor is unavailable for the active business unit.');
        }

        return $vendor;
    }

    private function assertPaymentTerm(int $paymentTermId): void
    {
        if (! DB::table('payment_terms')->find($paymentTermId)) {
            $this->invalid('payment_term_id', 'The selected payment terms were not found.');
        }
    }

    private function assertPurchasableItems(array $items): void
    {
        $itemIds = collect($items)->pluck('item_id')->unique()->values();
        $purchasableCount = DB::table('items')
            ->whereIn('id', $itemIds)
            ->where('is_active', true)
            ->where('is_purchasable', true)
            ->count();

        if ($purchasableCount !== $itemIds->count()) {
            $this->invalid('items', 'Item harus aktif dan tersedia untuk pembelian (PO/PR vendor).');
        }
    }

    /**
     * @return array{0: array<int, array<string, mixed>>, 1: string, 2: string, 3: string}
     */
    private function calculateLines(array $items): array
    {
        $subtotal = '0.00';
        $tax = '0.00';

        foreach ($items as &$item) {
            $item['subtotal'] = bcadd(bcmul((string) $item['qty'], (string) $item['unit_price'], 4), '0.005', 2);
            $item = IndonesianVat::line($item);
            $tax = bcadd($tax, $item['tax_amount'], 2);
            $subtotal = bcadd($subtotal, $item['subtotal'], 2);
        }
        unset($item);

        $total = bcadd($subtotal, $tax, 2);
        if (bccomp($total, '9999999999999.99', 2) > 0) {
            $this->invalid('items', 'The purchase order total exceeds the supported amount.');
        }

        return [$items, $subtotal, $tax, $total];
    }

    private function lockedOrder(object $unit, int $id): object
    {
        $order = $this->orders($unit)->lockForUpdate()->find($id);
        abort_unless($order, 404);

        return $order;
    }

    private function approve(object $unit, User $user, object $order): void
    {
        $alreadyApproved = DB::table('audit_logs')
            ->where('business_unit_id', $unit->id)
            ->where('auditable_type', 'PurchaseOrder')
            ->where('auditable_id', $order->id)
            ->where('action', 'APPROVAL_RECORDED')
            ->where('user_id', $user->id)
            ->when(
                DB::table('audit_logs')
                    ->where('business_unit_id', $unit->id)
                    ->where('auditable_type', 'PurchaseOrder')
                    ->where('auditable_id', $order->id)
                    ->where('action', 'REVISED')
                    ->max('id'),
                fn ($query, $lastRevisedId) => $query->where('id', '>', $lastRevisedId)
            )->exists();

        if ($alreadyApproved) {
            $this->invalid('action', 'Your approval is already recorded. Another approver must complete the next step.');
        }

        $next = $order->approval_count + 1;
        $this->orders($unit)->where('id', $order->id)->update(['approval_count' => $next, 'updated_at' => now()]);
        $this->audit($unit, $user, $order->id, 'APPROVAL_RECORDED', [
            'approval_count' => $order->approval_count,
        ], ['approval_count' => $next]);

        if ($next >= $order->required_approvals) {
            $this->updateStatus($unit, $user, $order, 'APPROVED', 'APPROVED');
            $this->notifications->notifyOrderDecision($unit, $order, 'APPROVED', null, $user);

            if ($order->is_intercompany) {
                $targetUnitId = DB::table('vendors')->where('id', $order->vendor_id)->value('linked_business_unit_id');
                if ($targetUnitId) {
                    $this->notifications->notifyIntercompanyApproved($unit, $order, (int) $targetUnitId);
                }
            }
        }
    }

    private function updateStatus(object $unit, User $user, object $order, string $status, string $action, array $extra = []): void
    {
        $changes = [...$extra, 'status' => $status, 'updated_at' => now()];
        if ($status === 'APPROVED') {
            $changes['approved_at'] = now();
            $changes['approved_by'] = $user->id;
        }
        $this->orders($unit)->where('id', $order->id)->update($changes);
        $this->audit($unit, $user, $order->id, $action, ['status' => $order->status], $changes);
    }

    private function insert(string $table, array $values): int
    {
        return DB::table($table)->insertGetId([...$values, 'created_at' => now(), 'updated_at' => now()]);
    }

    private function audit(object $unit, User $user, int $orderId, string $action, ?array $old, array $new): void
    {
        DB::table('audit_logs')->insert([
            'user_id' => $user->id,
            'business_unit_id' => $unit->id,
            'auditable_type' => 'PurchaseOrder',
            'auditable_id' => $orderId,
            'action' => $action,
            'old_values' => $old === null ? null : json_encode($old, JSON_THROW_ON_ERROR),
            'new_values' => json_encode($new, JSON_THROW_ON_ERROR),
            'created_at' => now(),
        ]);
    }

    private function invalid(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
