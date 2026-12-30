<?php

namespace App\Http\Controllers;

use App\Services\InventoryGuard;
use App\Services\ItemClassification;
use App\Services\PeriodClosing;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class InventoryController extends Controller
{
    private const ADJUSTMENT_TYPES = [
        'OPENING_BALANCE',
        'ADJUSTMENT_IN',
        'ADJUSTMENT_OUT',
    ];

    private const ADJUSTMENT_STATUSES = [
        'PENDING_APPROVAL',
        'APPROVED',
        'REJECTED',
    ];

    private const RESERVATION_STATUSES = [
        'ACTIVE',
        'PARTIALLY_FULFILLED',
        'FULFILLED',
        'RELEASED',
    ];

    public function balances(Request $request)
    {
        $unitId = (int) $request->attributes->get('businessUnit')->id;
        $keys = ['business_unit_id', 'site', 'warehouse', 'item_id', 'uom'];

        $paginator = DB::table('stock_movements')
            ->where('business_unit_id', $unitId)
            ->select($keys)
            ->selectRaw('SUM(qty) AS balance')
            ->groupBy(...$keys)
            ->orderBy('site')
            ->orderBy('warehouse')
            ->orderBy('item_id')
            ->orderBy('uom')
            ->paginate(100);

        $reservedRows = DB::table('stock_reservations')
            ->where('business_unit_id', $unitId)
            ->whereIn('status', InventoryGuard::ACTIVE_RESERVATION_STATUSES)
            ->select('site', 'warehouse', 'item_id')
            ->selectRaw('LOWER(uom) AS uom_lower, COALESCE(SUM(qty - fulfilled_qty), 0) AS reserved_qty')
            ->groupBy('site', 'warehouse', 'item_id', DB::raw('LOWER(uom)'))
            ->get();

        $reservedMap = [];
        foreach ($reservedRows as $r) {
            $reservedMap["{$r->site}::{$r->warehouse}::{$r->item_id}::{$r->uom_lower}"] = self::decimalString($r->reserved_qty);
        }

        $paginator->setCollection(
            $paginator->getCollection()->map(function (object $row) use ($reservedMap): object {
                $balance = self::decimalString($row->balance);
                $key = "{$row->site}::{$row->warehouse}::{$row->item_id}::".strtolower((string) $row->uom);
                $reserved = $reservedMap[$key] ?? '0.00';
                $row->balance = $balance;
                $row->reserved_qty = $reserved;
                $row->available_qty = bcsub($balance, $reserved, 2);

                return $row;
            })
        );

        return $paginator;
    }

    public function movements(Request $request)
    {
        $unitId = (int) $request->attributes->get('businessUnit')->id;

        return DB::table('stock_movements')
            ->leftJoin('stock_adjustments', function ($join) use ($unitId): void {
                $join->on('stock_adjustments.id', '=', 'stock_movements.document_id')
                    ->where('stock_adjustments.business_unit_id', '=', $unitId)
                    ->whereIn('stock_movements.kind', self::ADJUSTMENT_TYPES);
            })
            ->leftJoin('users as adjustment_users', 'adjustment_users.id', '=', 'stock_adjustments.created_by')
            ->where('stock_movements.business_unit_id', $unitId)
            ->select(
                'stock_movements.*',
                'stock_adjustments.reason as reason',
                'stock_adjustments.created_by as created_by',
                'adjustment_users.name as created_by_name',
                'stock_adjustments.created_at as recorded_at'
            )
            ->orderByDesc('stock_movements.movement_date')
            ->orderBy('stock_movements.kind')
            ->orderByDesc('stock_movements.line_id')
            ->paginate(100);
    }

    public function adjustments(Request $request): JsonResponse
    {
        $unit = $request->attributes->get('businessUnit');
        $filters = $request->validate([
            'type' => ['nullable', Rule::in(self::ADJUSTMENT_TYPES)],
            'status' => ['nullable', Rule::in(self::ADJUSTMENT_STATUSES)],
            'site' => ['nullable', 'string', 'max:32'],
            'warehouse' => ['nullable', 'string', 'max:32'],
            'item_id' => ['nullable', 'integer', 'min:1'],
            'search' => ['nullable', 'string', 'max:120'],
        ]);

        $query = $this->adjustmentsBaseQuery((int) $unit->id);

        if (! empty($filters['type'])) {
            $query->where('stock_adjustments.type', $filters['type']);
        }
        if (! empty($filters['status'])) {
            $query->where('stock_adjustments.status', $filters['status']);
        }
        if (! empty($filters['site'])) {
            $query->where('stock_adjustments.site', strtoupper(trim($filters['site'])));
        }
        if (! empty($filters['warehouse'])) {
            $query->where('stock_adjustments.warehouse', strtoupper(trim($filters['warehouse'])));
        }
        if (! empty($filters['item_id'])) {
            $query->where('stock_adjustments.item_id', (int) $filters['item_id']);
        }
        if (! empty($filters['search'])) {
            $term = '%'.strtolower(trim($filters['search'])).'%';
            $query->where(function ($q) use ($term): void {
                $q->whereRaw('LOWER(items.name) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(items.sku) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(stock_adjustments.site) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(stock_adjustments.warehouse) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(stock_adjustments.reason) LIKE ?', [$term])
                    ->orWhereRaw('LOWER(users.name) LIKE ?', [$term]);
            });
        }

        $paginator = $query
            ->orderByDesc('stock_adjustments.created_at')
            ->orderByDesc('stock_adjustments.id')
            ->paginate(50)
            ->withQueryString();

        $paginator->setCollection(
            $paginator->getCollection()->map(fn (object $row): object => self::formatAdjustmentRow($row))
        );

        $allForUnit = DB::table('stock_adjustments')
            ->where('business_unit_id', $unit->id)
            ->select('type', 'status', 'qty', 'uom')
            ->get();

        $summary = [
            'total_count' => $allForUnit->count(),
            'pending_count' => 0,
            'approved_count' => 0,
            'rejected_count' => 0,
            'opening_balance_count' => 0,
            'adjustment_in_count' => 0,
            'adjustment_out_count' => 0,
            'total_in_qty' => '0.00',
            'total_out_qty' => '0.00',
        ];

        $byUom = [];
        foreach ($allForUnit as $row) {
            if ($row->status === 'PENDING_APPROVAL') {
                $summary['pending_count']++;
            } elseif ($row->status === 'APPROVED') {
                $summary['approved_count']++;
            } elseif ($row->status === 'REJECTED') {
                $summary['rejected_count']++;
            }

            if ($row->type === 'OPENING_BALANCE') {
                $summary['opening_balance_count']++;
            } elseif ($row->type === 'ADJUSTMENT_IN') {
                $summary['adjustment_in_count']++;
            } elseif ($row->type === 'ADJUSTMENT_OUT') {
                $summary['adjustment_out_count']++;
            }

            if ($row->status !== 'APPROVED') {
                continue;
            }

            $byUom[$row->uom] ??= ['uom' => $row->uom, 'total_in_qty' => '0.00', 'total_out_qty' => '0.00'];
            $qty = self::decimalString($row->qty);
            $direction = bccomp($qty, '0.00', 2) >= 0 ? 'total_in_qty' : 'total_out_qty';
            $byUom[$row->uom][$direction] = bcadd($byUom[$row->uom][$direction], ltrim($qty, '-'), 2);
        }

        ksort($byUom);
        $summary['by_uom'] = array_values($byUom);
        foreach (['total_in_qty', 'total_out_qty'] as $direction) {
            $summary[$direction] = count($byUom) > 1 ? null : ($summary['by_uom'][0][$direction] ?? '0.00');
        }

        return response()->json([
            ...$paginator->toArray(),
            'summary' => $summary,
        ]);
    }

    public function storeAdjustment(Request $request): JsonResponse
    {
        $unit = $request->attributes->get('businessUnit');
        $user = $request->user();
        abort_unless($user->hasFullAccess() || $user->role === 'ADMIN_UNIT', 403);

        $location = ['required', 'regex:/^[A-Z0-9_-]{1,32}$/'];
        $data = $request->validate([
            'reference' => ['required', 'uuid'],
            'type' => ['required', Rule::in(self::ADJUSTMENT_TYPES)],
            'site' => $location,
            'warehouse' => $location,
            'item_id' => ['required', 'integer', Rule::exists('items', 'id')->where('is_active', true)],
            'uom' => ['required', 'string', 'max:20'],
            'qty' => ['required', 'numeric', 'regex:/^\d{1,10}(?:\.\d{1,2})?$/', 'min:0.01'],
            'date' => ['nullable', 'date_format:Y-m-d'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $uom = trim($data['uom']);
        $reason = trim($data['reason']);
        if ($uom === '') {
            throw ValidationException::withMessages(['uom' => 'Satuan wajib diisi.']);
        }
        if (mb_strlen($reason) < 3) {
            throw ValidationException::withMessages(['reason' => 'Alasan wajib diisi minimal 3 karakter.']);
        }

        $date = $data['date'] ?? CarbonImmutable::today(config('app.timezone'))->toDateString();
        $absQty = self::decimalString($data['qty']);
        $signedQty = $data['type'] === 'ADJUSTMENT_OUT'
            ? bcsub('0.00', $absQty, 2)
            : $absQty;

        return DB::transaction(function () use ($user, $unit, $data, $uom, $reason, $date, $absQty, $signedQty) {
            DB::table('business_units')->where('id', $unit->id)->lockForUpdate()->firstOrFail();

            $existing = DB::table('stock_adjustments')
                ->where('business_unit_id', $unit->id)
                ->where('reference', $data['reference'])
                ->first();

            if ($existing) {
                $matches = $existing->type === $data['type']
                    && $existing->site === $data['site']
                    && $existing->warehouse === $data['warehouse']
                    && (int) $existing->item_id === (int) $data['item_id']
                    && $existing->uom === $uom
                    && self::decimalString($existing->qty) === $signedQty
                    && $existing->date === $date
                    && $existing->reason === $reason;

                abort_unless($matches, 409, 'Referensi sudah digunakan untuk penyesuaian stok lain.');

                return response()->json($this->findAdjustment((int) $unit->id, (int) $existing->id), 200);
            }

            PeriodClosing::assertOpen((int) $unit->id, $date);
            InventoryGuard::ensurePhysicalItem((int) $data['item_id']);

            $beforeBalance = InventoryGuard::onHand((int) $unit->id, $data['site'], $data['warehouse'], (int) $data['item_id'], $uom);

            if ($data['type'] === 'ADJUSTMENT_OUT') {
                InventoryGuard::assertWarehouseAvailable(
                    (int) $unit->id,
                    $data['site'],
                    $data['warehouse'],
                    (int) $data['item_id'],
                    $uom,
                    $absQty,
                    null,
                    'qty'
                );
            }

            $afterBalance = bcadd($beforeBalance, $signedQty, 2);
            $now = now();

            $id = DB::table('stock_adjustments')->insertGetId([
                'business_unit_id' => $unit->id,
                'type' => $data['type'],
                'site' => $data['site'],
                'warehouse' => $data['warehouse'],
                'item_id' => (int) $data['item_id'],
                'uom' => $uom,
                'qty' => $signedQty,
                'before_balance' => $beforeBalance,
                'after_balance' => $afterBalance,
                'date' => $date,
                'reason' => $reason,
                'reference' => $data['reference'],
                'status' => 'PENDING_APPROVAL',
                'created_by' => $user->id,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('audit_logs')->insert([
                'user_id' => $user->id,
                'business_unit_id' => $unit->id,
                'auditable_type' => 'StockAdjustment',
                'auditable_id' => $id,
                'action' => 'SUBMITTED',
                'old_values' => json_encode([
                    'status' => null,
                    'balance' => $beforeBalance,
                ], JSON_THROW_ON_ERROR),
                'new_values' => json_encode([
                    'status' => 'PENDING_APPROVAL',
                    'type' => $data['type'],
                    'site' => $data['site'],
                    'warehouse' => $data['warehouse'],
                    'item_id' => (int) $data['item_id'],
                    'uom' => $uom,
                    'qty' => $signedQty,
                    'estimated_balance' => $afterBalance,
                    'date' => $date,
                    'reason' => $reason,
                    'reference' => $data['reference'],
                ], JSON_THROW_ON_ERROR),
                'created_at' => $now,
            ]);

            return response()->json($this->findAdjustment((int) $unit->id, (int) $id), 201);
        }, 3);
    }

    public function transitionAdjustment(Request $request, int $adjustment): JsonResponse
    {
        $unit = $request->attributes->get('businessUnit');
        $user = $request->user();
        abort_unless($user->hasFullAccess() || $user->role === 'APPROVER', 403, 'Hanya Approver atau Holding yang dapat menyetujui/menolak penyesuaian stok.');

        $data = $request->validate([
            'action' => ['required', Rule::in(['approve', 'reject'])],
            'reason' => ['required_if:action,reject', 'nullable', 'string', 'min:3', 'max:500'],
        ]);

        return DB::transaction(function () use ($unit, $user, $adjustment, $data) {
            DB::table('business_units')->where('id', $unit->id)->lockForUpdate()->firstOrFail();
            $record = DB::table('stock_adjustments')
                ->where('business_unit_id', $unit->id)
                ->where('id', $adjustment)
                ->lockForUpdate()
                ->first();
            abort_unless($record, 404);

            if ($record->status !== 'PENDING_APPROVAL') {
                abort(409, 'Pengajuan saldo awal / penyesuaian stok ini sudah diproses sebelumnya.');
            }

            if ($data['action'] === 'approve' && (int) $record->created_by === (int) $user->id) {
                throw ValidationException::withMessages([
                    'action' => 'Pembuat pengajuan stok tidak dapat menyetujui pengajuannya sendiri. Gunakan akun penyetuju lain.',
                ]);
            }

            $now = now();

            if ($data['action'] === 'reject') {
                $reason = trim((string) ($data['reason'] ?? ''));
                if (mb_strlen($reason) < 3) {
                    throw ValidationException::withMessages([
                        'reason' => 'Alasan penolakan wajib diisi minimal 3 karakter.',
                    ]);
                }

                DB::table('stock_adjustments')->where('id', $record->id)->update([
                    'status' => 'REJECTED',
                    'rejected_by' => $user->id,
                    'rejected_at' => $now,
                    'rejection_reason' => $reason,
                    'updated_at' => $now,
                ]);

                DB::table('audit_logs')->insert([
                    'user_id' => $user->id,
                    'business_unit_id' => $unit->id,
                    'auditable_type' => 'StockAdjustment',
                    'auditable_id' => $record->id,
                    'action' => 'REJECTED',
                    'old_values' => json_encode(['status' => 'PENDING_APPROVAL'], JSON_THROW_ON_ERROR),
                    'new_values' => json_encode(['status' => 'REJECTED', 'rejection_reason' => $reason], JSON_THROW_ON_ERROR),
                    'created_at' => $now,
                ]);

                return response()->json($this->findAdjustment((int) $unit->id, (int) $record->id));
            }

            PeriodClosing::assertOpen((int) $unit->id, $record->date);
            InventoryGuard::ensurePhysicalItem((int) $record->item_id);

            $signedQty = self::decimalString($record->qty);
            $beforeBalance = InventoryGuard::onHand((int) $unit->id, $record->site, $record->warehouse, (int) $record->item_id, $record->uom);

            if ($record->type === 'ADJUSTMENT_OUT') {
                InventoryGuard::assertWarehouseAvailable(
                    (int) $unit->id,
                    $record->site,
                    $record->warehouse,
                    (int) $record->item_id,
                    $record->uom,
                    ltrim($signedQty, '-'),
                    null,
                    'qty'
                );
            }

            $afterBalance = bcadd($beforeBalance, $signedQty, 2);

            DB::table('stock_adjustments')->where('id', $record->id)->update([
                'status' => 'APPROVED',
                'before_balance' => $beforeBalance,
                'after_balance' => $afterBalance,
                'approved_by' => $user->id,
                'approved_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('audit_logs')->insert([
                'user_id' => $user->id,
                'business_unit_id' => $unit->id,
                'auditable_type' => 'StockAdjustment',
                'auditable_id' => $record->id,
                'action' => 'APPROVED',
                'old_values' => json_encode([
                    'status' => 'PENDING_APPROVAL',
                    'balance' => $beforeBalance,
                ], JSON_THROW_ON_ERROR),
                'new_values' => json_encode([
                    'status' => 'APPROVED',
                    'type' => $record->type,
                    'qty' => $signedQty,
                    'balance' => $afterBalance,
                ], JSON_THROW_ON_ERROR),
                'created_at' => $now,
            ]);

            return response()->json($this->findAdjustment((int) $unit->id, (int) $record->id));
        }, 3);
    }

    public function reservations(Request $request): JsonResponse
    {
        $unit = $request->attributes->get('businessUnit');
        $filters = $request->validate([
            'status' => ['nullable', Rule::in(self::RESERVATION_STATUSES)],
            'sales_order_id' => ['nullable', 'integer', 'min:1'],
            'item_id' => ['nullable', 'integer', 'min:1'],
            'site' => ['nullable', 'string', 'max:32'],
            'warehouse' => ['nullable', 'string', 'max:32'],
        ]);

        $query = $this->reservationsBaseQuery((int) $unit->id);
        if (! empty($filters['status'])) {
            $query->where('stock_reservations.status', $filters['status']);
        }
        if (! empty($filters['sales_order_id'])) {
            $query->where('stock_reservations.sales_order_id', (int) $filters['sales_order_id']);
        }
        if (! empty($filters['item_id'])) {
            $query->where('stock_reservations.item_id', (int) $filters['item_id']);
        }
        if (! empty($filters['site'])) {
            $query->where('stock_reservations.site', strtoupper(trim($filters['site'])));
        }
        if (! empty($filters['warehouse'])) {
            $query->where('stock_reservations.warehouse', strtoupper(trim($filters['warehouse'])));
        }

        $paginator = $query
            ->orderByDesc('stock_reservations.created_at')
            ->orderByDesc('stock_reservations.id')
            ->paginate(50)
            ->withQueryString();

        $paginator->setCollection(
            $paginator->getCollection()->map(fn (object $row): object => self::formatReservationRow($row))
        );

        return response()->json($paginator->toArray());
    }

    public function storeReservation(Request $request): JsonResponse
    {
        $unit = $request->attributes->get('businessUnit');
        $user = $request->user();
        abort_unless($user->hasFullAccess() || $user->role === 'ADMIN_UNIT', 403);

        $location = ['required', 'regex:/^[A-Z0-9_-]{1,32}$/'];
        $data = $request->validate([
            'reference' => ['required', 'uuid'],
            'site' => $location,
            'warehouse' => $location,
            'item_id' => ['required', 'integer', Rule::exists('items', 'id')->where('is_active', true)],
            'uom' => ['required', 'string', 'max:20'],
            'qty' => ['required', 'numeric', 'regex:/^\d{1,10}(?:\.\d{1,2})?$/', 'min:0.01'],
            'sales_order_id' => ['nullable', 'integer', 'min:1'],
            'sales_order_item_id' => ['nullable', 'integer', 'min:1'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $uom = trim($data['uom']);
        $qty = self::decimalString($data['qty']);
        $notes = isset($data['notes']) && trim((string) $data['notes']) !== '' ? trim((string) $data['notes']) : null;
        $salesOrderId = isset($data['sales_order_id']) ? (int) $data['sales_order_id'] : null;
        $salesOrderItemId = isset($data['sales_order_item_id']) ? (int) $data['sales_order_item_id'] : null;

        return DB::transaction(function () use ($unit, $user, $data, $uom, $qty, $notes, $salesOrderId, $salesOrderItemId) {
            DB::table('business_units')->where('id', $unit->id)->lockForUpdate()->firstOrFail();

            $existing = DB::table('stock_reservations')
                ->where('business_unit_id', $unit->id)
                ->where('reference', $data['reference'])
                ->first();

            if ($existing) {
                $matches = $existing->site === $data['site']
                    && $existing->warehouse === $data['warehouse']
                    && (int) $existing->item_id === (int) $data['item_id']
                    && strtolower((string) $existing->uom) === strtolower($uom)
                    && self::decimalString($existing->qty) === $qty
                    && ($existing->sales_order_id !== null ? (int) $existing->sales_order_id : null) === $salesOrderId
                    && ($existing->sales_order_item_id !== null ? (int) $existing->sales_order_item_id : null) === $salesOrderItemId;

                abort_unless($matches, 409, 'Referensi sudah digunakan untuk reservasi stok lain.');

                return response()->json($this->findReservation((int) $unit->id, (int) $existing->id), 200);
            }

            InventoryGuard::ensurePhysicalItem((int) $data['item_id']);

            if ($salesOrderId !== null) {
                $order = DB::table('sales_orders')
                    ->where('business_unit_id', $unit->id)
                    ->where('id', $salesOrderId)
                    ->first();
                if (! $order) {
                    throw ValidationException::withMessages(['sales_order_id' => 'Sales Order tidak ditemukan pada PT aktif.']);
                }
            }

            if ($salesOrderItemId !== null) {
                $soItem = DB::table('sales_order_items')
                    ->where('business_unit_id', $unit->id)
                    ->where('id', $salesOrderItemId)
                    ->first();
                if (! $soItem || ($salesOrderId !== null && (int) $soItem->sales_order_id !== $salesOrderId)) {
                    throw ValidationException::withMessages(['sales_order_item_id' => 'Baris Sales Order tidak sesuai dengan Sales Order aktif.']);
                }
                if ((int) $soItem->item_id !== (int) $data['item_id'] || strtolower((string) $soItem->uom) !== strtolower($uom)) {
                    throw ValidationException::withMessages(['sales_order_item_id' => 'Item atau satuan reservasi harus sama dengan baris Sales Order.']);
                }
                $salesOrderId ??= (int) $soItem->sales_order_id;
            }

            InventoryGuard::assertWarehouseAvailable(
                (int) $unit->id,
                $data['site'],
                $data['warehouse'],
                (int) $data['item_id'],
                $uom,
                $qty,
                null,
                'qty'
            );

            $now = now();
            $id = DB::table('stock_reservations')->insertGetId([
                'business_unit_id' => $unit->id,
                'site' => $data['site'],
                'warehouse' => $data['warehouse'],
                'item_id' => (int) $data['item_id'],
                'uom' => $uom,
                'qty' => $qty,
                'fulfilled_qty' => '0.00',
                'sales_order_id' => $salesOrderId,
                'sales_order_item_id' => $salesOrderItemId,
                'status' => 'ACTIVE',
                'reference' => $data['reference'],
                'notes' => $notes,
                'created_by' => $user->id,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('audit_logs')->insert([
                'user_id' => $user->id,
                'business_unit_id' => $unit->id,
                'auditable_type' => 'StockReservation',
                'auditable_id' => $id,
                'action' => 'RESERVED',
                'old_values' => null,
                'new_values' => json_encode([
                    'site' => $data['site'],
                    'warehouse' => $data['warehouse'],
                    'item_id' => (int) $data['item_id'],
                    'uom' => $uom,
                    'qty' => $qty,
                    'sales_order_id' => $salesOrderId,
                    'reference' => $data['reference'],
                ], JSON_THROW_ON_ERROR),
                'created_at' => $now,
            ]);

            return response()->json($this->findReservation((int) $unit->id, (int) $id), 201);
        }, 3);
    }

    public function releaseReservation(Request $request, int $reservation): JsonResponse
    {
        $unit = $request->attributes->get('businessUnit');
        $user = $request->user();
        abort_unless($user->hasFullAccess() || in_array($user->role, ['ADMIN_UNIT', 'APPROVER'], true), 403);

        return DB::transaction(function () use ($unit, $user, $reservation) {
            DB::table('business_units')->where('id', $unit->id)->lockForUpdate()->firstOrFail();
            $record = DB::table('stock_reservations')
                ->where('business_unit_id', $unit->id)
                ->where('id', $reservation)
                ->lockForUpdate()
                ->first();
            abort_unless($record, 404);

            if (! in_array($record->status, InventoryGuard::ACTIVE_RESERVATION_STATUSES, true)) {
                abort(409, $record->status === 'RELEASED'
                    ? 'Reservasi stok sudah dilepas sebelumnya.'
                    : 'Reservasi stok yang sudah terpenuhi tidak dapat dilepas.');
            }

            $now = now();
            DB::table('stock_reservations')->where('id', $record->id)->update([
                'status' => 'RELEASED',
                'released_by' => $user->id,
                'released_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('audit_logs')->insert([
                'user_id' => $user->id,
                'business_unit_id' => $unit->id,
                'auditable_type' => 'StockReservation',
                'auditable_id' => $record->id,
                'action' => 'RELEASED',
                'old_values' => json_encode(['status' => $record->status], JSON_THROW_ON_ERROR),
                'new_values' => json_encode(['status' => 'RELEASED'], JSON_THROW_ON_ERROR),
                'created_at' => $now,
            ]);

            return response()->json($this->findReservation((int) $unit->id, (int) $record->id));
        }, 3);
    }

    public function fulfillReservation(Request $request, int $reservation): JsonResponse
    {
        $unit = $request->attributes->get('businessUnit');
        $user = $request->user();
        abort_unless($user->hasFullAccess() || $user->role === 'ADMIN_UNIT', 403);

        $data = $request->validate([
            'qty' => ['nullable', 'numeric', 'regex:/^\d{1,10}(?:\.\d{1,2})?$/', 'min:0.01'],
        ]);

        return DB::transaction(function () use ($unit, $user, $reservation, $data) {
            DB::table('business_units')->where('id', $unit->id)->lockForUpdate()->firstOrFail();
            $record = DB::table('stock_reservations')
                ->where('business_unit_id', $unit->id)
                ->where('id', $reservation)
                ->lockForUpdate()
                ->first();
            abort_unless($record, 404);

            if (! in_array($record->status, InventoryGuard::ACTIVE_RESERVATION_STATUSES, true)) {
                abort(409, $record->status === 'FULFILLED'
                    ? 'Reservasi stok sudah terpenuhi sebelumnya.'
                    : 'Reservasi stok yang sudah dilepas tidak dapat dipenuhi.');
            }

            $remaining = bcsub(self::decimalString($record->qty), self::decimalString($record->fulfilled_qty), 2);
            $fulfillQty = isset($data['qty']) ? self::decimalString($data['qty']) : $remaining;

            if (bccomp($fulfillQty, $remaining, 2) > 0) {
                throw ValidationException::withMessages([
                    'qty' => "Jumlah pemenuhan melebihi sisa reservasi ({$remaining} {$record->uom}).",
                ]);
            }

            $nextFulfilled = bcadd(self::decimalString($record->fulfilled_qty), $fulfillQty, 2);
            $isComplete = bccomp($nextFulfilled, self::decimalString($record->qty), 2) >= 0;
            $nextStatus = $isComplete ? 'FULFILLED' : 'PARTIALLY_FULFILLED';
            $now = now();

            DB::table('stock_reservations')->where('id', $record->id)->update([
                'fulfilled_qty' => $nextFulfilled,
                'status' => $nextStatus,
                'fulfilled_by' => $user->id,
                'fulfilled_at' => $isComplete ? $now : $record->fulfilled_at,
                'updated_at' => $now,
            ]);

            DB::table('audit_logs')->insert([
                'user_id' => $user->id,
                'business_unit_id' => $unit->id,
                'auditable_type' => 'StockReservation',
                'auditable_id' => $record->id,
                'action' => $nextStatus,
                'old_values' => json_encode([
                    'status' => $record->status,
                    'fulfilled_qty' => self::decimalString($record->fulfilled_qty),
                ], JSON_THROW_ON_ERROR),
                'new_values' => json_encode([
                    'status' => $nextStatus,
                    'fulfilled_qty' => $nextFulfilled,
                ], JSON_THROW_ON_ERROR),
                'created_at' => $now,
            ]);

            return response()->json($this->findReservation((int) $unit->id, (int) $record->id));
        }, 3);
    }

    public function analytics(Request $request): JsonResponse
    {
        $unit = $request->attributes->get('businessUnit');
        $filters = $request->validate([
            'days' => ['nullable', 'integer', Rule::in([0, 30, 60, 90, 180, 365])],
            'uom' => ['nullable', 'string', 'max:20'],
        ]);

        $days = array_key_exists('days', $filters) ? (int) $filters['days'] : 90;
        $requestedUom = isset($filters['uom']) && trim($filters['uom']) !== '' && strtolower(trim($filters['uom'])) !== 'all'
            ? trim($filters['uom'])
            : null;

        $today = CarbonImmutable::today(config('app.timezone'));
        $since = $days > 0 ? $today->subDays($days - 1)->toDateString() : null;

        $allBalances = DB::table('stock_movements')
            ->join('items', 'items.id', '=', 'stock_movements.item_id')
            ->where('stock_movements.business_unit_id', $unit->id)
            ->select(
                'stock_movements.site',
                'stock_movements.warehouse',
                'stock_movements.item_id',
                'stock_movements.uom',
                'items.sku',
                'items.name as item_name',
                'items.category'
            )
            ->selectRaw('SUM(stock_movements.qty) AS balance')
            ->groupBy(
                'stock_movements.site',
                'stock_movements.warehouse',
                'stock_movements.item_id',
                'stock_movements.uom',
                'items.sku',
                'items.name',
                'items.category'
            )
            ->get();

        $uomBuckets = [];
        foreach ($allBalances as $row) {
            $u = (string) $row->uom;
            if (! isset($uomBuckets[$u])) {
                $uomBuckets[$u] = ['uom' => $u, 'balance_rows' => 0, 'total_balance' => 0.0, 'positive_balance' => 0.0];
            }
            $bal = (float) $row->balance;
            $uomBuckets[$u]['balance_rows']++;
            $uomBuckets[$u]['total_balance'] = round($uomBuckets[$u]['total_balance'] + $bal, 2);
            if ($bal > 0) {
                $uomBuckets[$u]['positive_balance'] = round($uomBuckets[$u]['positive_balance'] + $bal, 2);
            }
        }
        usort($uomBuckets, fn (array $a, array $b) => $b['balance_rows'] <=> $a['balance_rows'] ?: strcmp($a['uom'], $b['uom']));

        $requestedUom ??= $uomBuckets[0]['uom'] ?? null;
        $filteredBalances = $requestedUom !== null
            ? $allBalances->filter(fn (object $r) => (string) $r->uom === $requestedUom)->values()
            : $allBalances;

        $locationsSet = [];
        $itemsSet = [];
        $positiveRows = 0;
        $zeroRows = 0;
        $negativeRows = 0;
        $itemAgg = [];
        $warehouseAgg = [];
        $negativeItems = [];

        foreach ($filteredBalances as $row) {
            $bal = round((float) $row->balance, 2);
            $locKey = "{$row->site}/{$row->warehouse}";
            $locationsSet[$locKey] = true;
            $itemsSet[(int) $row->item_id] = true;

            if ($bal > 0) {
                $positiveRows++;
            } elseif ($bal < 0) {
                $negativeRows++;
                $negativeItems[] = [
                    'site' => (string) $row->site,
                    'warehouse' => (string) $row->warehouse,
                    'item_id' => (int) $row->item_id,
                    'sku' => (string) $row->sku,
                    'item_name' => (string) $row->item_name,
                    'uom' => (string) $row->uom,
                    'balance' => $bal,
                ];
            } else {
                $zeroRows++;
            }

            $itemKey = "{$row->item_id}::{$row->uom}";
            if (! isset($itemAgg[$itemKey])) {
                $itemAgg[$itemKey] = [
                    'item_id' => (int) $row->item_id,
                    'sku' => (string) $row->sku,
                    'item_name' => (string) $row->item_name,
                    'category' => (string) ($row->category ?? ''),
                    'uom' => (string) $row->uom,
                    'balance' => 0.0,
                    'locations_count' => 0,
                    'negative_locations' => 0,
                ];
            }
            $itemAgg[$itemKey]['balance'] = round($itemAgg[$itemKey]['balance'] + $bal, 2);
            $itemAgg[$itemKey]['locations_count']++;
            if ($bal < 0) {
                $itemAgg[$itemKey]['negative_locations']++;
            }

            if (! isset($warehouseAgg[$locKey])) {
                $warehouseAgg[$locKey] = [
                    'location_key' => $locKey,
                    'site' => (string) $row->site,
                    'warehouse' => (string) $row->warehouse,
                    'label' => self::formatLocationLabel((string) $row->site, (string) $row->warehouse),
                    'total_balance' => 0.0,
                    'positive_balance' => 0.0,
                    'item_ids' => [],
                    'row_count' => 0,
                    'positive_rows' => 0,
                    'negative_rows' => 0,
                ];
            }
            $warehouseAgg[$locKey]['total_balance'] = round($warehouseAgg[$locKey]['total_balance'] + $bal, 2);
            if ($bal > 0) {
                $warehouseAgg[$locKey]['positive_balance'] = round($warehouseAgg[$locKey]['positive_balance'] + $bal, 2);
                $warehouseAgg[$locKey]['positive_rows']++;
            } elseif ($bal < 0) {
                $warehouseAgg[$locKey]['negative_rows']++;
            }
            $warehouseAgg[$locKey]['item_ids'][(int) $row->item_id] = true;
            $warehouseAgg[$locKey]['row_count']++;
        }

        $stockByItem = array_values($itemAgg);
        usort($stockByItem, fn (array $a, array $b) => abs($b['balance']) <=> abs($a['balance']));
        $stockByItem = array_slice($stockByItem, 0, 12);

        $stockByWarehouse = array_map(function (array $wh): array {
            $wh['item_count'] = count($wh['item_ids']);
            unset($wh['item_ids']);

            return $wh;
        }, array_values($warehouseAgg));
        usort($stockByWarehouse, fn (array $a, array $b) => $b['positive_balance'] <=> $a['positive_balance']);

        $movementsQuery = DB::table('stock_movements')
            ->where('business_unit_id', $unit->id)
            ->when($requestedUom !== null, fn ($q) => $q->where('uom', $requestedUom))
            ->when($since !== null, fn ($q) => $q->where('movement_date', '>=', $since))
            ->orderBy('movement_date')
            ->orderBy('document_id')
            ->orderBy('line_id');

        $movements = $movementsQuery->get();

        $openingBalance = 0.0;
        if ($since !== null) {
            $openingBalance = round((float) DB::table('stock_movements')
                ->where('business_unit_id', $unit->id)
                ->when($requestedUom !== null, fn ($q) => $q->where('uom', $requestedUom))
                ->where('movement_date', '<', $since)
                ->sum('qty'), 2);
        }

        $totalIn = 0.0;
        $totalOut = 0.0;
        $distinctDates = [];
        foreach ($movements as $m) {
            $distinctDates[(string) $m->movement_date] = true;
        }
        $useWeekly = count($distinctDates) > 35;

        $trendMap = [];
        $kindMap = [];
        $sourceToWarehouse = [];
        $warehouseToDest = [];
        $warehouseInbound = [];
        $warehouseOutbound = [];

        $sourceLabel = [
            'PO_RECEIPT' => 'Penerimaan PO',
            'SO_RETURN' => 'Retur SO',
            'TRANSFER_IN' => 'Transfer Masuk',
            'OPENING_BALANCE' => 'Saldo Awal',
            'ADJUSTMENT_IN' => 'Penyesuaian Masuk',
        ];
        $destLabel = [
            'SO_DELIVERY' => 'Pengiriman SO',
            'TRANSFER_OUT' => 'Transfer Keluar',
            'ADJUSTMENT_OUT' => 'Penyesuaian Keluar',
        ];

        foreach ($movements as $m) {
            $qty = round((float) $m->qty, 2);
            $absQty = abs($qty);
            $kind = (string) $m->kind;
            $rawDate = (string) $m->movement_date;
            $bucketDate = $useWeekly
                ? CarbonImmutable::parse($rawDate)->startOfWeek()->toDateString()
                : $rawDate;

            if (! isset($trendMap[$bucketDate])) {
                $trendMap[$bucketDate] = [
                    'date' => $bucketDate,
                    'inbound' => 0.0,
                    'outbound' => 0.0,
                    'net' => 0.0,
                    'cumulative' => 0.0,
                    'po_receipt' => 0.0,
                    'so_delivery' => 0.0,
                    'so_return' => 0.0,
                    'transfer_in' => 0.0,
                    'transfer_out' => 0.0,
                    'opening_balance' => 0.0,
                    'adjustment_in' => 0.0,
                    'adjustment_out' => 0.0,
                ];
            }

            if ($qty >= 0) {
                $totalIn = round($totalIn + $qty, 2);
                $trendMap[$bucketDate]['inbound'] = round($trendMap[$bucketDate]['inbound'] + $qty, 2);
            } else {
                $totalOut = round($totalOut + $absQty, 2);
                $trendMap[$bucketDate]['outbound'] = round($trendMap[$bucketDate]['outbound'] + $absQty, 2);
            }
            $trendMap[$bucketDate]['net'] = round($trendMap[$bucketDate]['net'] + $qty, 2);

            $kindField = strtolower($kind);
            if (array_key_exists($kindField, $trendMap[$bucketDate])) {
                $trendMap[$bucketDate][$kindField] = round($trendMap[$bucketDate][$kindField] + $absQty, 2);
            }

            if (! isset($kindMap[$kind])) {
                $kindMap[$kind] = ['kind' => $kind, 'count' => 0, 'total_qty' => 0.0];
            }
            $kindMap[$kind]['count']++;
            $kindMap[$kind]['total_qty'] = round($kindMap[$kind]['total_qty'] + $absQty, 2);

            $whNode = 'Gudang: '.self::formatLocationLabel((string) $m->site, (string) $m->warehouse);
            if ($qty > 0 && isset($sourceLabel[$kind])) {
                $src = $sourceLabel[$kind];
                $linkKey = "{$src}=>{$whNode}";
                $sourceToWarehouse[$linkKey] = ($sourceToWarehouse[$linkKey] ?? 0.0) + $qty;
                $warehouseInbound[$whNode] = ($warehouseInbound[$whNode] ?? 0.0) + $qty;
            } elseif ($qty < 0 && isset($destLabel[$kind])) {
                $dst = $destLabel[$kind];
                $linkKey = "{$whNode}=>{$dst}";
                $warehouseToDest[$linkKey] = ($warehouseToDest[$linkKey] ?? 0.0) + $absQty;
                $warehouseOutbound[$whNode] = ($warehouseOutbound[$whNode] ?? 0.0) + $absQty;
            }
        }

        ksort($trendMap);
        $running = $openingBalance;
        $movementTrend = [];
        foreach ($trendMap as $point) {
            $running = round($running + $point['net'], 2);
            $point['cumulative'] = $running;
            $movementTrend[] = $point;
        }

        $movementByKind = array_values($kindMap);
        usort($movementByKind, fn (array $a, array $b) => $b['total_qty'] <=> $a['total_qty']);

        // Build guaranteed acyclic 3-column Sankey: Sources -> Warehouses -> Destinations/Remaining
        $sankeyNodesMap = [];
        $sankeyLinks = [];
        $addNode = function (string $name, string $category, string $color) use (&$sankeyNodesMap): void {
            if (! isset($sankeyNodesMap[$name])) {
                $sankeyNodesMap[$name] = [
                    'name' => $name,
                    'category' => $category,
                    'color' => $color,
                ];
            }
        };

        $sourceColors = [
            'Penerimaan PO' => 'positive',
            'Retur SO' => 'chart-2',
            'Transfer Masuk' => 'chart-6',
            'Saldo Awal' => 'chart-3',
            'Penyesuaian Masuk' => 'chart-5',
        ];
        $destColors = [
            'Pengiriman SO' => 'chart-4',
            'Transfer Keluar' => 'negative',
            'Penyesuaian Keluar' => 'negative',
            'Saldo Tersedia' => 'chart-1',
        ];

        foreach ($sourceToWarehouse as $key => $val) {
            $rounded = round($val, 2);
            if ($rounded <= 0) {
                continue;
            }
            [$src, $wh] = explode('=>', $key, 2);
            $addNode($src, 'source', $sourceColors[$src] ?? 'chart-3');
            $addNode($wh, 'warehouse', 'chart-1');
            $sankeyLinks[] = ['source' => $src, 'target' => $wh, 'value' => $rounded];
        }

        foreach ($warehouseToDest as $key => $val) {
            $rounded = round($val, 2);
            if ($rounded <= 0) {
                continue;
            }
            [$wh, $dst] = explode('=>', $key, 2);
            $addNode($wh, 'warehouse', 'chart-1');
            $addNode($dst, 'destination', $destColors[$dst] ?? 'chart-4');
            $sankeyLinks[] = ['source' => $wh, 'target' => $dst, 'value' => $rounded];
        }

        foreach ($warehouseInbound as $wh => $inVal) {
            $remaining = round($inVal - ($warehouseOutbound[$wh] ?? 0.0), 2);
            if ($remaining > 0) {
                $addNode($wh, 'warehouse', 'chart-1');
                $addNode('Saldo Tersedia', 'destination', 'chart-2');
                $sankeyLinks[] = ['source' => $wh, 'target' => 'Saldo Tersedia', 'value' => $remaining];
            }
        }

        return response()->json([
            'summary' => [
                'total_locations' => count($locationsSet),
                'total_items' => count($itemsSet),
                'balance_rows' => $filteredBalances->count(),
                'positive_rows' => $positiveRows,
                'zero_rows' => $zeroRows,
                'negative_rows' => $negativeRows,
                'movements_count' => $movements->count(),
                'total_in' => round($totalIn, 2),
                'total_out' => round($totalOut, 2),
                'net_change' => round($totalIn - $totalOut, 2),
                'period_days' => $days,
                'granularity' => $useWeekly ? 'week' : 'day',
                'since' => $since,
                'as_of' => $today->toDateString(),
                'active_uom' => $requestedUom,
                'available_uoms' => $uomBuckets,
            ],
            'stock_by_item' => $stockByItem,
            'stock_by_warehouse' => $stockByWarehouse,
            'movement_trend' => $movementTrend,
            'movement_by_kind' => $movementByKind,
            'flow_sankey' => [
                'nodes' => array_values($sankeyNodesMap),
                'links' => $sankeyLinks,
            ],
            'negative_items' => $negativeItems,
        ]);
    }

    public function transfer(Request $request)
    {
        $unit = $request->attributes->get('businessUnit')->id;
        abort_unless($request->user()->hasFullAccess() || $request->user()->role === 'ADMIN_UNIT', 403);
        $location = ['required', 'regex:/^[A-Z0-9_-]{1,32}$/'];
        $data = $request->validate([
            'reference' => ['required', 'uuid'], 'from_site' => $location, 'from_warehouse' => $location,
            'to_site' => $location, 'to_warehouse' => $location, 'destination_unit_id' => ['required', 'integer'],
            'item_id' => ['required', 'integer'], 'uom' => ['required', 'string', 'max:20'],
            'qty' => ['required', 'numeric', 'regex:/^\d{1,10}(?:\.\d{1,2})?$/', 'min:0.01'],
        ]);
        abort_if($unit != $data['destination_unit_id'] && ! $request->user()->hasFullAccess(), 403);
        abort_if($unit == $data['destination_unit_id'] && $data['from_site'] === $data['to_site'] && $data['from_warehouse'] === $data['to_warehouse'], 422, 'Choose a different destination.');

        return DB::transaction(function () use ($request, $data, $unit) {
            DB::table('business_units')->where('id', $unit)->lockForUpdate()->firstOrFail();
            $existing = DB::table('stock_transfers')->where('business_unit_id', $unit)->where('reference', $data['reference'])->first();
            if ($existing) {
                foreach ($data as $key => $value) {
                    abort_if($value != $existing->$key, 409, 'Reference already used for another transfer.');
                }

                return response()->json(['id' => $existing->id]);
            }
            InventoryGuard::ensurePhysicalItem((int) $data['item_id']);

            abort_unless(DB::table('business_units')->where('is_active', true)->where('id', $data['destination_unit_id'])->exists(), 422, 'Unit bisnis tujuan tidak aktif atau tidak ditemukan.');
            InventoryGuard::assertWarehouseAvailable(
                (int) $unit,
                $data['from_site'],
                $data['from_warehouse'],
                (int) $data['item_id'],
                $data['uom'],
                (string) $data['qty'],
                null,
                'qty'
            );
            $transferDate = today()->toDateString();
            PeriodClosing::assertOpen((int) $unit, $transferDate);
            if ((int) $data['destination_unit_id'] !== (int) $unit) {
                PeriodClosing::assertOpen((int) $data['destination_unit_id'], $transferDate);
            }
            $id = DB::table('stock_transfers')->insertGetId([...$data, 'business_unit_id' => $unit, 'date' => $transferDate, 'created_by' => $request->user()->id]);

            DB::table('audit_logs')->insert([
                'user_id' => $request->user()->id,
                'business_unit_id' => $unit,
                'auditable_type' => 'StockTransfer',
                'auditable_id' => $id,
                'action' => 'CREATED',
                'old_values' => null,
                'new_values' => json_encode([...$data, 'date' => $transferDate], JSON_THROW_ON_ERROR),
                'created_at' => now(),
            ]);

            return response()->json(['id' => $id], 201);
        }, 3);
    }

    public function closePeriod(Request $request): JsonResponse
    {
        abort_unless($request->user()->hasFullAccess(), 403, 'Hanya Owner atau Superadmin yang dapat menutup periode pembukuan.');
        $data = $request->validate([
            'period' => ['required', 'date_format:Y-m'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);
        $period = $data['period'];
        $unit = (int) $request->attributes->get('businessUnit')->id;
        abort_if($period >= CarbonImmutable::today(config('app.timezone'))->format('Y-m'), 422, 'Hanya periode bulan yang sudah berakhir yang dapat ditutup.');

        return DB::transaction(function () use ($request, $unit, $period, $data) {
            DB::table('business_units')->where('id', $unit)->lockForUpdate()->firstOrFail();
            $key = ['business_unit_id' => $unit, 'period' => $period];
            $existing = DB::table('closed_periods')->where($key)->first();
            if ($existing) {
                return response()->json($existing);
            }

            $now = now();
            $closed = [
                ...$key,
                'closed_by' => $request->user()->id,
                'closed_at' => $now,
                'notes' => isset($data['notes']) && trim((string) $data['notes']) !== '' ? trim((string) $data['notes']) : null,
            ];
            DB::table('closed_periods')->insert($closed);

            DB::table('audit_logs')->insert([
                'user_id' => $request->user()->id,
                'business_unit_id' => $unit,
                'auditable_type' => 'ClosedPeriod',
                'auditable_id' => (int) str_replace('-', '', $period),
                'action' => 'PERIOD_CLOSED',
                'old_values' => null,
                'new_values' => json_encode(['period' => $period, 'notes' => $closed['notes']], JSON_THROW_ON_ERROR),
                'created_at' => $now,
            ]);

            return response()->json($closed, 201);
        }, 3);
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $unitId = (int) $request->attributes->get('businessUnit')->id;
        $filters = $request->validate([
            'auditable_type' => ['nullable', 'string', 'max:60'],
            'action' => ['nullable', 'string', 'max:60'],
            'auditable_id' => ['nullable', 'integer', 'min:1'],
        ]);

        $query = DB::table('audit_logs')
            ->leftJoin('users', 'users.id', '=', 'audit_logs.user_id')
            ->where('audit_logs.business_unit_id', $unitId)
            ->when($filters['auditable_type'] ?? null, fn ($q, $v) => $q->where('audit_logs.auditable_type', $v))
            ->when($filters['action'] ?? null, fn ($q, $v) => $q->where('audit_logs.action', $v))
            ->when($filters['auditable_id'] ?? null, fn ($q, $v) => $q->where('audit_logs.auditable_id', (int) $v))
            ->select(
                'audit_logs.id',
                'audit_logs.business_unit_id',
                'audit_logs.user_id',
                'users.name as actor_name',
                'users.role as actor_role',
                'audit_logs.auditable_type',
                'audit_logs.auditable_id',
                'audit_logs.action',
                'audit_logs.old_values',
                'audit_logs.new_values',
                'audit_logs.created_at'
            )
            ->orderByDesc('audit_logs.id');

        $paginator = $query->paginate(50)->withQueryString();
        $paginator->setCollection(
            $paginator->getCollection()->map(function (object $row): object {
                $row->old_values = $row->old_values ? json_decode($row->old_values, true) : null;
                $row->new_values = $row->new_values ? json_decode($row->new_values, true) : null;

                return $row;
            })
        );

        return response()->json($paginator->toArray());
    }

    public function closing(Request $request)
    {
        $data = $request->validate(['period' => ['required', 'date_format:Y-m']]);
        $start = CarbonImmutable::createFromFormat('!Y-m', $data['period']);
        $query = DB::table('closing_entries')->where('business_unit_id', $request->attributes->get('businessUnit')->id)
            ->whereBetween('entry_date', [$start->toDateString(), $start->endOfMonth()->toDateString()]);

        $vat = fn ($table, $date) => DB::table($table)
            ->where('business_unit_id', $request->attributes->get('businessUnit')->id)
            ->whereBetween(DB::raw("COALESCE(tax_invoice_date, $date)"), [$start->toDateString(), $start->endOfMonth()->toDateString()]);
        $sales = $vat('sales_invoices', 'date');
        $creditNotes = DB::table('sales_credit_notes')
            ->where('business_unit_id', $request->attributes->get('businessUnit')->id)
            ->whereBetween('date', [$start->toDateString(), $start->endOfMonth()->toDateString()]);
        $purchases = $vat('vendor_invoices', 'invoice_date');
        $outputGross = self::decimalString((clone $sales)->sum('tax_amount'));
        $outputCreditNote = self::decimalString((clone $creditNotes)->sum('tax_amount'));
        $output = bcsub($outputGross, $outputCreditNote, 2);
        $input = self::decimalString((clone $purchases)->where('input_tax_creditable', true)->sum('tax_amount'));
        $inputTotal = self::decimalString((clone $purchases)->sum('tax_amount'));

        $totals = (clone $query)
            ->select('kind', 'debit', 'credit')
            ->selectRaw('SUM(amount) AS amount')
            ->groupBy('kind', 'debit', 'credit')
            ->get()
            ->map(function (object $row): object {
                $row->amount = self::decimalString($row->amount);

                return $row;
            });

        $closure = DB::table('closed_periods')
            ->leftJoin('users', 'users.id', '=', 'closed_periods.closed_by')
            ->where('closed_periods.business_unit_id', $request->attributes->get('businessUnit')->id)
            ->where('closed_periods.period', $data['period'])
            ->first([
                'closed_periods.business_unit_id',
                'closed_periods.period',
                'closed_periods.closed_by',
                'users.name as closed_by_name',
                'closed_periods.closed_at',
                'closed_periods.notes',
            ]);

        return [
            'vat' => [
                'output' => $output,
                'input_creditable' => $input,
                'input_total' => $inputTotal,
                'net' => bcsub($output, $input, 2),
                'unclassified_invoices' => $sales->whereNull('tax_amount')->count() + $purchases->whereNull('tax_amount')->count(),
            ],
            'period' => $data['period'],
            'closure' => $closure,
            'totals' => $totals,
            'entries' => $query->orderBy('entry_date')->orderBy('kind')->orderBy('document_id')->paginate(100)->withQueryString(),
        ];
    }

    private function adjustmentsBaseQuery(int $unitId)
    {
        return DB::table('stock_adjustments')
            ->join('items', 'items.id', '=', 'stock_adjustments.item_id')
            ->join('users', 'users.id', '=', 'stock_adjustments.created_by')
            ->leftJoin('users as approvers', 'approvers.id', '=', 'stock_adjustments.approved_by')
            ->leftJoin('users as rejectors', 'rejectors.id', '=', 'stock_adjustments.rejected_by')
            ->join('business_units', 'business_units.id', '=', 'stock_adjustments.business_unit_id')
            ->where('stock_adjustments.business_unit_id', $unitId)
            ->select(
                'stock_adjustments.id',
                'stock_adjustments.business_unit_id',
                'business_units.code as business_unit_code',
                'business_units.name as business_unit_name',
                'stock_adjustments.type',
                'stock_adjustments.status',
                'stock_adjustments.site',
                'stock_adjustments.warehouse',
                'stock_adjustments.item_id',
                'items.sku',
                'items.name as item_name',
                'stock_adjustments.uom',
                'stock_adjustments.qty',
                'stock_adjustments.before_balance',
                'stock_adjustments.after_balance',
                'stock_adjustments.date',
                'stock_adjustments.reason',
                'stock_adjustments.reference',
                'stock_adjustments.created_by',
                'users.name as created_by_name',
                'users.email as created_by_email',
                'users.role as created_by_role',
                'stock_adjustments.approved_by',
                'approvers.name as approved_by_name',
                'stock_adjustments.approved_at',
                'stock_adjustments.rejected_by',
                'rejectors.name as rejected_by_name',
                'stock_adjustments.rejected_at',
                'stock_adjustments.rejection_reason',
                'stock_adjustments.created_at',
                'stock_adjustments.updated_at'
            );
    }

    private function findAdjustment(int $unitId, int $id): object
    {
        $row = $this->adjustmentsBaseQuery($unitId)
            ->where('stock_adjustments.id', $id)
            ->firstOrFail();

        return self::formatAdjustmentRow($row);
    }

    private function reservationsBaseQuery(int $unitId)
    {
        return DB::table('stock_reservations')
            ->join('items', 'items.id', '=', 'stock_reservations.item_id')
            ->join('users as creators', 'creators.id', '=', 'stock_reservations.created_by')
            ->leftJoin('users as releasers', 'releasers.id', '=', 'stock_reservations.released_by')
            ->leftJoin('users as fulfillers', 'fulfillers.id', '=', 'stock_reservations.fulfilled_by')
            ->leftJoin('sales_orders', 'sales_orders.id', '=', 'stock_reservations.sales_order_id')
            ->where('stock_reservations.business_unit_id', $unitId)
            ->select(
                'stock_reservations.id',
                'stock_reservations.business_unit_id',
                'stock_reservations.site',
                'stock_reservations.warehouse',
                'stock_reservations.item_id',
                'items.sku',
                'items.name as item_name',
                'stock_reservations.uom',
                'stock_reservations.qty',
                'stock_reservations.fulfilled_qty',
                'stock_reservations.sales_order_id',
                'sales_orders.number as sales_order_number',
                'stock_reservations.sales_order_item_id',
                'stock_reservations.status',
                'stock_reservations.reference',
                'stock_reservations.notes',
                'stock_reservations.created_by',
                'creators.name as created_by_name',
                'stock_reservations.released_by',
                'releasers.name as released_by_name',
                'stock_reservations.released_at',
                'stock_reservations.fulfilled_by',
                'fulfillers.name as fulfilled_by_name',
                'stock_reservations.fulfilled_at',
                'stock_reservations.created_at',
                'stock_reservations.updated_at'
            );
    }

    private function findReservation(int $unitId, int $id): object
    {
        $row = $this->reservationsBaseQuery($unitId)
            ->where('stock_reservations.id', $id)
            ->firstOrFail();

        return self::formatReservationRow($row);
    }

    private static function formatReservationRow(object $row): object
    {
        $row->id = (int) $row->id;
        $row->business_unit_id = (int) $row->business_unit_id;
        $row->item_id = (int) $row->item_id;
        $row->sales_order_id = $row->sales_order_id !== null ? (int) $row->sales_order_id : null;
        $row->sales_order_item_id = $row->sales_order_item_id !== null ? (int) $row->sales_order_item_id : null;
        $row->created_by = (int) $row->created_by;
        $row->released_by = $row->released_by !== null ? (int) $row->released_by : null;
        $row->fulfilled_by = $row->fulfilled_by !== null ? (int) $row->fulfilled_by : null;
        $row->qty = self::decimalString($row->qty);
        $row->fulfilled_qty = self::decimalString($row->fulfilled_qty);
        $row->remaining_qty = in_array($row->status, InventoryGuard::ACTIVE_RESERVATION_STATUSES, true)
            ? bcsub($row->qty, $row->fulfilled_qty, 2)
            : '0.00';

        return $row;
    }

    private static function formatAdjustmentRow(object $row): object
    {
        $row->id = (int) $row->id;
        $row->business_unit_id = (int) $row->business_unit_id;
        $row->item_id = (int) $row->item_id;
        $row->created_by = (int) $row->created_by;
        $row->approved_by = $row->approved_by !== null ? (int) $row->approved_by : null;
        $row->rejected_by = $row->rejected_by !== null ? (int) $row->rejected_by : null;
        $row->qty = self::decimalString($row->qty);
        $row->before_balance = self::decimalString($row->before_balance);
        $row->after_balance = self::decimalString($row->after_balance);

        return $row;
    }

    private static function formatLocationLabel(string $site, string $warehouse): string
    {
        $fmt = static fn (string $code): string => ucwords(strtolower(str_replace(['_', '-'], ' ', $code)));

        return $fmt($site).' / '.$fmt($warehouse);
    }

    private static function decimalString(mixed $value): string
    {
        if ($value === null || $value === '') {
            return '0.00';
        }
        if (is_int($value) || is_float($value)) {
            return sprintf('%.2f', $value);
        }
        $trimmed = trim((string) $value);
        if ($trimmed === '') {
            return '0.00';
        }
        if (stripos($trimmed, 'e') !== false) {
            return sprintf('%.2f', (float) $trimmed);
        }

        return bcadd($trimmed, '0', 2);
    }
}
