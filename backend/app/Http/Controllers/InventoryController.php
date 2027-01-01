<?php

namespace App\Http\Controllers;

use App\Services\ItemClassification;
use App\Services\PeriodClosing;
use App\Services\WarehouseStock;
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

    public function balances(Request $request)
    {
        $keys = ['business_unit_id', 'site', 'warehouse', 'item_id', 'uom'];

        return DB::table('stock_movements')->where('business_unit_id', $request->attributes->get('businessUnit')->id)
            ->select($keys)->selectRaw('SUM(qty) AS balance')->groupBy(...$keys)->orderBy('site')->orderBy('warehouse')->orderBy('item_id')->orderBy('uom')->paginate(100);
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
            'site' => ['nullable', 'string', 'max:32'],
            'warehouse' => ['nullable', 'string', 'max:32'],
            'item_id' => ['nullable', 'integer', 'min:1'],
            'search' => ['nullable', 'string', 'max:120'],
        ]);

        $query = $this->adjustmentsBaseQuery((int) $unit->id);

        if (! empty($filters['type'])) {
            $query->where('stock_adjustments.type', $filters['type']);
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
            ->select('type', 'qty')
            ->get();

        $summary = [
            'total_count' => $allForUnit->count(),
            'opening_balance_count' => 0,
            'adjustment_in_count' => 0,
            'adjustment_out_count' => 0,
            'total_in_qty' => '0.00',
            'total_out_qty' => '0.00',
        ];

        foreach ($allForUnit as $row) {
            $qty = self::decimalString($row->qty);
            if ($row->type === 'OPENING_BALANCE') {
                $summary['opening_balance_count']++;
            } elseif ($row->type === 'ADJUSTMENT_IN') {
                $summary['adjustment_in_count']++;
            } elseif ($row->type === 'ADJUSTMENT_OUT') {
                $summary['adjustment_out_count']++;
            }

            if (bccomp($qty, '0.00', 2) >= 0) {
                $summary['total_in_qty'] = bcadd($summary['total_in_qty'], $qty, 2);
            } else {
                $summary['total_out_qty'] = bcadd($summary['total_out_qty'], bcsub('0.00', $qty, 2), 2);
            }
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

            PeriodClosing::assertOpen($unit->id, $date);
            $this->ensurePhysicalItem((int) $data['item_id']);

            $beforeBalance = self::decimalString(
                DB::table('stock_movements')
                    ->where([
                        'business_unit_id' => $unit->id,
                        'site' => $data['site'],
                        'warehouse' => $data['warehouse'],
                        'item_id' => (int) $data['item_id'],
                        'uom' => $uom,
                    ])
                    ->sum('qty')
            );

            if ($data['type'] === 'ADJUSTMENT_OUT' && bccomp(WarehouseStock::available($unit->id, $data['site'], $data['warehouse'], $data['item_id'], $uom), $absQty, 2) < 0) {
                throw ValidationException::withMessages([
                    'qty' => "Stok tidak mencukupi untuk pengurangan. Saldo tersedia di {$data['site']} / {$data['warehouse']}: {$beforeBalance} {$uom}.",
                ]);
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
                'created_by' => $user->id,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('audit_logs')->insert([
                'user_id' => $user->id,
                'business_unit_id' => $unit->id,
                'auditable_type' => 'StockAdjustment',
                'auditable_id' => $id,
                'action' => $data['type'],
                'old_values' => json_encode([
                    'balance' => $beforeBalance,
                ]),
                'new_values' => json_encode([
                    'type' => $data['type'],
                    'site' => $data['site'],
                    'warehouse' => $data['warehouse'],
                    'item_id' => (int) $data['item_id'],
                    'uom' => $uom,
                    'qty' => $signedQty,
                    'balance' => $afterBalance,
                    'date' => $date,
                    'reason' => $reason,
                    'reference' => $data['reference'],
                ]),
                'created_at' => $now,
            ]);

            return response()->json($this->findAdjustment((int) $unit->id, (int) $id), 201);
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

        // Only metric units with a fixed conversion share a reporting bucket.
        $reportMovements = DB::table('stock_movements')->where('business_unit_id', $unit->id)
            ->select('business_unit_id', 'site', 'warehouse', 'item_id', 'kind', 'movement_date', 'document_id', 'line_id')
            ->selectRaw("CASE LOWER(TRIM(uom))
                WHEN 'g' THEN 'Kg' WHEN 'kg' THEN 'Kg'
                WHEN 'ml' THEN 'L' WHEN 'l' THEN 'L' ELSE uom END AS uom")
            ->selectRaw("CASE WHEN LOWER(TRIM(uom)) IN ('g', 'ml') THEN qty * 0.001 ELSE qty END AS qty");
        $requestedUom = match (strtolower($requestedUom ?? '')) {
            'g', 'kg' => 'Kg',
            'ml', 'l' => 'L',
            default => $requestedUom,
        };

        $allBalances = DB::query()->fromSub($reportMovements, 'stock_movements')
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
            $uomBuckets[$u]['total_balance'] = round($uomBuckets[$u]['total_balance'] + $bal, 5);
            if ($bal > 0) {
                $uomBuckets[$u]['positive_balance'] = round($uomBuckets[$u]['positive_balance'] + $bal, 5);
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
            $bal = round((float) $row->balance, 5);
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
            $itemAgg[$itemKey]['balance'] = round($itemAgg[$itemKey]['balance'] + $bal, 5);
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
            $warehouseAgg[$locKey]['total_balance'] = round($warehouseAgg[$locKey]['total_balance'] + $bal, 5);
            if ($bal > 0) {
                $warehouseAgg[$locKey]['positive_balance'] = round($warehouseAgg[$locKey]['positive_balance'] + $bal, 5);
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

        $movementsQuery = DB::query()->fromSub($reportMovements, 'stock_movements')
            ->where('business_unit_id', $unit->id)
            ->when($requestedUom !== null, fn ($q) => $q->where('uom', $requestedUom))
            ->when($since !== null, fn ($q) => $q->where('movement_date', '>=', $since))
            ->orderBy('movement_date')
            ->orderBy('document_id')
            ->orderBy('line_id');

        $movements = $movementsQuery->get();

        $openingBalance = 0.0;
        if ($since !== null) {
            $openingBalance = round((float) DB::query()->fromSub($reportMovements, 'stock_movements')
                ->where('business_unit_id', $unit->id)
                ->when($requestedUom !== null, fn ($q) => $q->where('uom', $requestedUom))
                ->where('movement_date', '<', $since)
                ->sum('qty'), 5);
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
            $qty = round((float) $m->qty, 5);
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
                $totalIn = round($totalIn + $qty, 5);
                $trendMap[$bucketDate]['inbound'] = round($trendMap[$bucketDate]['inbound'] + $qty, 5);
            } else {
                $totalOut = round($totalOut + $absQty, 5);
                $trendMap[$bucketDate]['outbound'] = round($trendMap[$bucketDate]['outbound'] + $absQty, 5);
            }
            $trendMap[$bucketDate]['net'] = round($trendMap[$bucketDate]['net'] + $qty, 5);

            $kindField = strtolower($kind);
            if (array_key_exists($kindField, $trendMap[$bucketDate])) {
                $trendMap[$bucketDate][$kindField] = round($trendMap[$bucketDate][$kindField] + $absQty, 5);
            }

            if (! isset($kindMap[$kind])) {
                $kindMap[$kind] = ['kind' => $kind, 'count' => 0, 'total_qty' => 0.0];
            }
            $kindMap[$kind]['count']++;
            $kindMap[$kind]['total_qty'] = round($kindMap[$kind]['total_qty'] + $absQty, 5);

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
            $running = round($running + $point['net'], 5);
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
            $rounded = round($val, 5);
            if ($rounded <= 0) {
                continue;
            }
            [$src, $wh] = explode('=>', $key, 5);
            $addNode($src, 'source', $sourceColors[$src] ?? 'chart-3');
            $addNode($wh, 'warehouse', 'chart-1');
            $sankeyLinks[] = ['source' => $src, 'target' => $wh, 'value' => $rounded];
        }

        foreach ($warehouseToDest as $key => $val) {
            $rounded = round($val, 5);
            if ($rounded <= 0) {
                continue;
            }
            [$wh, $dst] = explode('=>', $key, 5);
            $addNode($wh, 'warehouse', 'chart-1');
            $addNode($dst, 'destination', $destColors[$dst] ?? 'chart-4');
            $sankeyLinks[] = ['source' => $wh, 'target' => $dst, 'value' => $rounded];
        }

        foreach ($warehouseInbound as $wh => $inVal) {
            $remaining = round($inVal - ($warehouseOutbound[$wh] ?? 0.0), 5);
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
                'total_in' => round($totalIn, 5),
                'total_out' => round($totalOut, 5),
                'net_change' => round($totalIn - $totalOut, 5),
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
            $this->ensurePhysicalItem((int) $data['item_id']);

            abort_unless(DB::table('business_units')->where('is_active', true)->where('id', $data['destination_unit_id'])->exists(), 422);
            $date = today()->toDateString();
            PeriodClosing::assertOpen($unit, $date);
            PeriodClosing::assertOpen($data['destination_unit_id'], $date);
            $available = WarehouseStock::available($unit, $data['from_site'], $data['from_warehouse'], $data['item_id'], $data['uom']);
            abort_if(bccomp($available, (string) $data['qty'], 2) < 0, 422, 'Insufficient available stock.');
            $id = DB::table('stock_transfers')->insertGetId([...$data, 'business_unit_id' => $unit, 'date' => today()->toDateString(), 'created_by' => $request->user()->id]);

            return response()->json(['id' => $id], 201);
        }, 3);
    }

    public function closePeriod(Request $request): JsonResponse
    {
        abort_unless($request->user()->hasFullAccess(), 403);
        $period = $request->validate(['period' => ['required', 'date_format:Y-m']])['period'];
        $unit = $request->attributes->get('businessUnit')->id;
        abort_if($period >= today()->format('Y-m'), 422, 'Hanya bulan yang sudah berakhir dapat ditutup.');

        return DB::transaction(function () use ($request, $unit, $period) {
            DB::table('business_units')->where('id', $unit)->lockForUpdate()->firstOrFail();
            $key = ['business_unit_id' => $unit, 'period' => $period];
            $existing = DB::table('closed_periods')->where($key)->first();
            if ($existing) {
                return response()->json($existing);
            }
            $closed = $key + ['closed_by' => $request->user()->id, 'closed_at' => now()];
            DB::table('closed_periods')->insert($closed);

            return response()->json($closed, 201);
        }, 3);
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
        $purchases = $vat('vendor_invoices', 'invoice_date');
        $output = self::decimalString((clone $sales)->sum('tax_amount'));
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

        return [
            'vat' => [
                'output' => $output,
                'input_creditable' => $input,
                'input_total' => $inputTotal,
                'net' => bcsub($output, $input, 2),
                'unclassified_invoices' => $sales->whereNull('tax_amount')->count() + $purchases->whereNull('tax_amount')->count(),
            ],
            'period' => $data['period'],
            'closure' => DB::table('closed_periods')->where(['business_unit_id' => $request->attributes->get('businessUnit')->id, 'period' => $data['period']])->first(),
            'totals' => $totals,
            'entries' => $query->orderBy('entry_date')->orderBy('kind')->orderBy('document_id')->paginate(100)->withQueryString(),
        ];
    }

    private function ensurePhysicalItem(int $itemId): void
    {
        $item = DB::table('items')->where('id', $itemId)->sharedLock()->first(['item_type']);
        if (! $item || $item->item_type === ItemClassification::SERVICE) {
            throw ValidationException::withMessages(['item_id' => 'Pilih barang fisik untuk transaksi stok.']);
        }
    }

    private function adjustmentsBaseQuery(int $unitId)
    {
        return DB::table('stock_adjustments')
            ->join('items', 'items.id', '=', 'stock_adjustments.item_id')
            ->join('users', 'users.id', '=', 'stock_adjustments.created_by')
            ->join('business_units', 'business_units.id', '=', 'stock_adjustments.business_unit_id')
            ->where('stock_adjustments.business_unit_id', $unitId)
            ->select(
                'stock_adjustments.id',
                'stock_adjustments.business_unit_id',
                'business_units.code as business_unit_code',
                'business_units.name as business_unit_name',
                'stock_adjustments.type',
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

    private static function formatAdjustmentRow(object $row): object
    {
        $row->id = (int) $row->id;
        $row->business_unit_id = (int) $row->business_unit_id;
        $row->item_id = (int) $row->item_id;
        $row->created_by = (int) $row->created_by;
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
