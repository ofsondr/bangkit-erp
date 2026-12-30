<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InventoryGuard
{
    public const ACTIVE_RESERVATION_STATUSES = ['ACTIVE', 'PARTIALLY_FULFILLED'];

    public static function ensurePhysicalItem(int $itemId, string $field = 'item_id'): void
    {
        $item = DB::table('items')->where('id', $itemId)->sharedLock()->first(['id', 'item_type', 'is_active']);
        if (! $item || ! $item->is_active || $item->item_type === ItemClassification::SERVICE) {
            throw ValidationException::withMessages([
                $field => 'Pilih barang fisik yang aktif untuk transaksi stok gudang. Item jasa tidak membentuk stok.',
            ]);
        }
    }

    public static function onHand(int $unitId, string $site, string $warehouse, int $itemId, string $uom): string
    {
        $sum = DB::table('stock_movements')
            ->where('business_unit_id', $unitId)
            ->where('site', $site)
            ->where('warehouse', $warehouse)
            ->where('item_id', $itemId)
            ->whereRaw('LOWER(uom) = ?', [strtolower(trim($uom))])
            ->sum('qty');

        return self::decimal($sum);
    }

    public static function reservedQty(
        int $unitId,
        string $site,
        string $warehouse,
        int $itemId,
        string $uom,
        ?int $excludeSalesOrderId = null,
    ): string {
        $query = DB::table('stock_reservations')
            ->where('business_unit_id', $unitId)
            ->where('site', $site)
            ->where('warehouse', $warehouse)
            ->where('item_id', $itemId)
            ->whereRaw('LOWER(uom) = ?', [strtolower(trim($uom))])
            ->whereIn('status', self::ACTIVE_RESERVATION_STATUSES);

        if ($excludeSalesOrderId !== null) {
            $query->where(function ($sub) use ($excludeSalesOrderId): void {
                $sub->whereNull('sales_order_id')
                    ->orWhere('sales_order_id', '!=', $excludeSalesOrderId);
            });
        }

        $sum = $query->selectRaw('COALESCE(SUM(qty - fulfilled_qty), 0) AS reserved')->value('reserved');

        return self::decimal($sum);
    }

    public static function availableQty(
        int $unitId,
        string $site,
        string $warehouse,
        int $itemId,
        string $uom,
        ?int $excludeSalesOrderId = null,
    ): string {
        $onHand = self::onHand($unitId, $site, $warehouse, $itemId, $uom);
        $reserved = self::reservedQty($unitId, $site, $warehouse, $itemId, $uom, $excludeSalesOrderId);

        return bcsub($onHand, $reserved, 2);
    }

    public static function unitAvailableQty(
        int $unitId,
        int $itemId,
        string $uom,
        ?int $excludeSalesOrderId = null,
    ): string {
        $onHand = self::decimal(
            DB::table('stock_movements')
                ->where('business_unit_id', $unitId)
                ->where('item_id', $itemId)
                ->whereRaw('LOWER(uom) = ?', [strtolower(trim($uom))])
                ->sum('qty')
        );

        $reservedQuery = DB::table('stock_reservations')
            ->where('business_unit_id', $unitId)
            ->where('item_id', $itemId)
            ->whereRaw('LOWER(uom) = ?', [strtolower(trim($uom))])
            ->whereIn('status', self::ACTIVE_RESERVATION_STATUSES);

        if ($excludeSalesOrderId !== null) {
            $reservedQuery->where(function ($sub) use ($excludeSalesOrderId): void {
                $sub->whereNull('sales_order_id')
                    ->orWhere('sales_order_id', '!=', $excludeSalesOrderId);
            });
        }

        $reserved = self::decimal(
            $reservedQuery->selectRaw('COALESCE(SUM(qty - fulfilled_qty), 0) AS reserved')->value('reserved')
        );

        return bcsub($onHand, $reserved, 2);
    }

    public static function assertWarehouseAvailable(
        int $unitId,
        string $site,
        string $warehouse,
        int $itemId,
        string $uom,
        string $requiredQty,
        ?int $excludeSalesOrderId = null,
        string $field = 'warehouse',
    ): void {
        $required = self::decimal($requiredQty);
        $onHand = self::onHand($unitId, $site, $warehouse, $itemId, $uom);
        $reserved = self::reservedQty($unitId, $site, $warehouse, $itemId, $uom, $excludeSalesOrderId);
        $available = bcsub($onHand, $reserved, 2);

        if (bccomp($available, $required, 2) < 0) {
            $detail = bccomp($reserved, '0.00', 2) > 0
                ? "Saldo fisik {$onHand} {$uom}, terreservasi {$reserved} {$uom}, tersedia {$available} {$uom}."
                : "Saldo tersedia di {$site} / {$warehouse}: {$available} {$uom}.";

            throw ValidationException::withMessages([
                $field => "Stok tidak mencukupi di {$site} / {$warehouse}. {$detail}",
            ]);
        }
    }

    public static function consumeSalesOrderReservations(
        int $unitId,
        int $actorId,
        int $salesOrderId,
        string $site,
        string $warehouse,
        int $itemId,
        string $uom,
        string $shippedQty,
    ): void {
        $remainingToConsume = self::decimal($shippedQty);
        if (bccomp($remainingToConsume, '0.00', 2) <= 0) {
            return;
        }

        $reservations = DB::table('stock_reservations')
            ->where('business_unit_id', $unitId)
            ->where('sales_order_id', $salesOrderId)
            ->where('site', $site)
            ->where('warehouse', $warehouse)
            ->where('item_id', $itemId)
            ->whereRaw('LOWER(uom) = ?', [strtolower(trim($uom))])
            ->whereIn('status', self::ACTIVE_RESERVATION_STATUSES)
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        $now = now();
        foreach ($reservations as $res) {
            if (bccomp($remainingToConsume, '0.00', 2) <= 0) {
                break;
            }

            $openQty = bcsub(self::decimal($res->qty), self::decimal($res->fulfilled_qty), 2);
            if (bccomp($openQty, '0.00', 2) <= 0) {
                continue;
            }

            $consume = bccomp($remainingToConsume, $openQty, 2) >= 0 ? $openQty : $remainingToConsume;
            $nextFulfilled = bcadd(self::decimal($res->fulfilled_qty), $consume, 2);
            $isComplete = bccomp($nextFulfilled, self::decimal($res->qty), 2) >= 0;
            $nextStatus = $isComplete ? 'FULFILLED' : 'PARTIALLY_FULFILLED';

            DB::table('stock_reservations')->where('id', $res->id)->update([
                'fulfilled_qty' => $nextFulfilled,
                'status' => $nextStatus,
                'fulfilled_by' => $actorId,
                'fulfilled_at' => $isComplete ? $now : $res->fulfilled_at,
                'updated_at' => $now,
            ]);

            DB::table('audit_logs')->insert([
                'user_id' => $actorId,
                'business_unit_id' => $unitId,
                'auditable_type' => 'StockReservation',
                'auditable_id' => $res->id,
                'action' => $isComplete ? 'FULFILLED' : 'PARTIALLY_FULFILLED',
                'old_values' => json_encode([
                    'status' => $res->status,
                    'fulfilled_qty' => self::decimal($res->fulfilled_qty),
                ], JSON_THROW_ON_ERROR),
                'new_values' => json_encode([
                    'status' => $nextStatus,
                    'fulfilled_qty' => $nextFulfilled,
                    'consumed_qty' => $consume,
                    'sales_order_id' => $salesOrderId,
                ], JSON_THROW_ON_ERROR),
                'created_at' => $now,
            ]);

            $remainingToConsume = bcsub($remainingToConsume, $consume, 2);
        }
    }

    public static function decimal(mixed $value): string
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
