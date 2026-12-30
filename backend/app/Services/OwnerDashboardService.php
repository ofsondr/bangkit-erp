<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class OwnerDashboardService
{
    /**
     * @return array<string, mixed>
     */
    public function build(?string $requestedPeriod = null): array
    {
        $tz = config('app.timezone');
        $today = CarbonImmutable::today($tz);
        $todayStr = $today->toDateString();
        $soonStr = $today->addDays(7)->toDateString();
        $laterStr = $today->addDays(14)->toDateString();

        $period = $requestedPeriod ?: $today->format('Y-m');
        $periodStart = CarbonImmutable::createFromFormat('!Y-m', $period, $tz);
        $periodEnd = $periodStart->endOfMonth();
        $periodStartStr = $periodStart->toDateString();
        $periodEndStr = $periodEnd->toDateString();

        $units = DB::table('business_units')
            ->where('is_active', true)
            ->orderBy('code')
            ->get(['id', 'code', 'name', 'type']);

        $unitMap = [];
        foreach ($units as $u) {
            $unitMap[(int) $u->id] = [
                'id' => (int) $u->id,
                'code' => (string) $u->code,
                'name' => (string) $u->name,
                'type' => (string) $u->type,
                'ar_open' => '0.00',
                'ar_overdue' => '0.00',
                'ar_open_count' => 0,
                'ap_external_open' => '0.00',
                'ap_external_overdue' => '0.00',
                'ap_intercompany_open' => '0.00',
                'ap_open_count' => 0,
                'net_ar_ap' => '0.00',
                'stock_estimated_value' => '0.00',
                'stock_sku_count' => 0,
                'stock_warehouse_count' => 0,
                'stock_low_count' => 0,
                'stock_uom_summary' => [],
                'closing_sales_gross' => '0.00',
                'closing_purchases_gross' => '0.00',
                'closing_cash_in' => '0.00',
                'closing_cash_out' => '0.00',
                'closing_net_cash' => '0.00',
                'vat_output' => '0.00',
                'vat_input_creditable' => '0.00',
                'vat_input_total' => '0.00',
                'vat_net' => '0.00',
                'vat_unclassified_invoices' => 0,
                'pending_po_count' => 0,
                'pending_po_amount' => '0.00',
            ];
        }

        // --- 1. AR Open & Aging across all active PT ---
        $arBuckets = ['current' => '0.00', 'days_1_30' => '0.00', 'days_31_60' => '0.00', 'over_60' => '0.00'];
        $arOpenTotal = '0.00';
        $arOverdueTotal = '0.00';
        $arOpenCount = 0;

        $openSalesInvoices = DB::table('sales_invoices')
            ->whereRaw('(total_amount - COALESCE(credit_note_amount, 0) - paid_amount) > 0')
            ->get(['business_unit_id', 'due_date', 'total_amount', 'credit_note_amount', 'paid_amount']);

        foreach ($openSalesInvoices as $inv) {
            $unitId = (int) $inv->business_unit_id;
            if (! isset($unitMap[$unitId])) {
                continue;
            }
            $netInvoice = bcsub(self::decimal($inv->total_amount), self::decimal($inv->credit_note_amount ?? '0'), 2);
            $balance = bcsub($netInvoice, self::decimal($inv->paid_amount), 2);
            if (bccomp($balance, '0.00', 2) <= 0) {
                continue;
            }
            $days = (int) $today->diffInDays((string) $inv->due_date, false);
            $bucket = match (true) {
                $days >= 0 => 'current',
                $days >= -30 => 'days_1_30',
                $days >= -60 => 'days_31_60',
                default => 'over_60',
            };
            $arBuckets[$bucket] = bcadd($arBuckets[$bucket], $balance, 2);
            $arOpenTotal = bcadd($arOpenTotal, $balance, 2);
            $arOpenCount++;
            $unitMap[$unitId]['ar_open'] = bcadd($unitMap[$unitId]['ar_open'], $balance, 2);
            $unitMap[$unitId]['ar_open_count']++;
            if ($days < 0) {
                $arOverdueTotal = bcadd($arOverdueTotal, $balance, 2);
                $unitMap[$unitId]['ar_overdue'] = bcadd($unitMap[$unitId]['ar_overdue'], $balance, 2);
            }
        }

        // --- 2. AP Open & Aging across all active PT (External vs Intercompany) ---
        $apExtBuckets = ['overdue' => '0.00', 'due_0_7' => '0.00', 'due_8_14' => '0.00', 'due_over_14' => '0.00'];
        $apIcBuckets = ['overdue' => '0.00', 'due_0_7' => '0.00', 'due_8_14' => '0.00', 'due_over_14' => '0.00'];
        $apExtOpenTotal = '0.00';
        $apExtOverdueTotal = '0.00';
        $apIcOpenTotal = '0.00';
        $apExtOpenCount = 0;
        $apIcOpenCount = 0;

        $openVendorInvoices = DB::table('vendor_invoices')
            ->whereIn('payment_status', ['UNPAID', 'PARTIAL'])
            ->get(['business_unit_id', 'due_date', 'total_amount', 'paid_amount', 'is_intercompany']);

        foreach ($openVendorInvoices as $inv) {
            $unitId = (int) $inv->business_unit_id;
            if (! isset($unitMap[$unitId])) {
                continue;
            }
            $balance = bcsub(self::decimal($inv->total_amount), self::decimal($inv->paid_amount), 2);
            if (bccomp($balance, '0.00', 2) <= 0) {
                continue;
            }
            $dueStr = (string) $inv->due_date;
            $bucket = match (true) {
                $dueStr < $todayStr => 'overdue',
                $dueStr <= $soonStr => 'due_0_7',
                $dueStr <= $laterStr => 'due_8_14',
                default => 'due_over_14',
            };
            if ((bool) $inv->is_intercompany) {
                $apIcBuckets[$bucket] = bcadd($apIcBuckets[$bucket], $balance, 2);
                $apIcOpenTotal = bcadd($apIcOpenTotal, $balance, 2);
                $apIcOpenCount++;
                $unitMap[$unitId]['ap_intercompany_open'] = bcadd($unitMap[$unitId]['ap_intercompany_open'], $balance, 2);
            } else {
                $apExtBuckets[$bucket] = bcadd($apExtBuckets[$bucket], $balance, 2);
                $apExtOpenTotal = bcadd($apExtOpenTotal, $balance, 2);
                $apExtOpenCount++;
                $unitMap[$unitId]['ap_external_open'] = bcadd($unitMap[$unitId]['ap_external_open'], $balance, 2);
                $unitMap[$unitId]['ap_open_count']++;
                if ($bucket === 'overdue') {
                    $apExtOverdueTotal = bcadd($apExtOverdueTotal, $balance, 2);
                    $unitMap[$unitId]['ap_external_overdue'] = bcadd($unitMap[$unitId]['ap_external_overdue'], $balance, 2);
                }
            }
        }

        // --- 3. Pending Approvals & Open Intake across PT ---
        $pendingPos = DB::table('purchase_orders')
            ->where('status', 'PENDING_APPROVAL')
            ->selectRaw('business_unit_id, COUNT(*) as cnt, SUM(total_amount) as amt')
            ->groupBy('business_unit_id')
            ->get();

        $pendingPoCount = 0;
        $pendingPoAmount = '0.00';
        foreach ($pendingPos as $row) {
            $unitId = (int) $row->business_unit_id;
            $cnt = (int) $row->cnt;
            $amt = self::decimal($row->amt);
            $pendingPoCount += $cnt;
            $pendingPoAmount = bcadd($pendingPoAmount, $amt, 2);
            if (isset($unitMap[$unitId])) {
                $unitMap[$unitId]['pending_po_count'] = $cnt;
                $unitMap[$unitId]['pending_po_amount'] = $amt;
            }
        }

        $pendingPrCount = (int) DB::table('purchase_requests')
            ->where('status', 'PENDING_APPROVAL')
            ->count();

        $openCpoCount = (int) DB::table('customer_purchase_orders')
            ->whereIn('status', ['DITERIMA', 'VALIDASI', 'DRAFT', 'VALIDATED'])
            ->count();

        // --- 4. Stock Overview across PT ---
        $priceKey = static fn (object $row): string => "{$row->business_unit_id}:{$row->item_id}:{$row->uom}";
        $poAvgPrices = DB::table('purchase_order_items as lines')
            ->join('purchase_orders as orders', 'orders.id', '=', 'lines.purchase_order_id')
            ->select('orders.business_unit_id', 'lines.item_id', 'lines.uom')
            ->selectRaw('AVG(lines.unit_price) as avg_price')
            ->groupBy('orders.business_unit_id', 'lines.item_id', 'lines.uom')
            ->get()->keyBy($priceKey);

        $soAvgPrices = DB::table('sales_order_items')
            ->select('business_unit_id', 'item_id', 'uom')
            ->selectRaw('AVG(unit_price) as avg_price')
            ->groupBy('business_unit_id', 'item_id', 'uom')
            ->get()->keyBy($priceKey);

        $stockRows = DB::table('stock_movements')
            ->join('items', 'items.id', '=', 'stock_movements.item_id')
            ->select(
                'stock_movements.business_unit_id',
                'stock_movements.site',
                'stock_movements.warehouse',
                'stock_movements.item_id',
                'stock_movements.uom',
                'items.sku',
                'items.name as item_name',
                'items.category',
            )
            ->selectRaw('SUM(stock_movements.qty) as balance')
            ->groupBy(
                'stock_movements.business_unit_id',
                'stock_movements.site',
                'stock_movements.warehouse',
                'stock_movements.item_id',
                'stock_movements.uom',
                'items.sku',
                'items.name',
                'items.category',
            )
            ->get();

        $stockEstimatedTotal = '0.00';
        $globalActiveSkus = [];
        $globalWarehouses = [];
        $stockLowAlertCount = 0;
        $unitSkus = [];
        $unitWarehouses = [];
        $unitUoms = [];
        $categoryMap = [];
        $itemTotals = [];
        $lowStockPositions = [];

        foreach ($stockRows as $row) {
            $unitId = (int) $row->business_unit_id;
            if (! isset($unitMap[$unitId])) {
                continue;
            }
            $balance = self::decimal($row->balance);
            if (bccomp($balance, '0.00', 2) <= 0) {
                continue;
            }
            $itemId = (int) $row->item_id;
            $key = $priceKey($row);
            $rawPrice = $poAvgPrices[$key]->avg_price ?? $soAvgPrices[$key]->avg_price ?? 0;
            $unitPrice = self::decimal($rawPrice);
            $estValue = bcmul($balance, $unitPrice, 2);

            $stockEstimatedTotal = bcadd($stockEstimatedTotal, $estValue, 2);
            $globalActiveSkus[$itemId] = true;
            $whKey = "{$unitId}:{$row->site}:{$row->warehouse}";
            $globalWarehouses[$whKey] = true;

            $unitMap[$unitId]['stock_estimated_value'] = bcadd($unitMap[$unitId]['stock_estimated_value'], $estValue, 2);
            $unitSkus[$unitId][$itemId] = true;
            $unitWarehouses[$unitId]["{$row->site}:{$row->warehouse}"] = true;
            $uom = (string) $row->uom;
            $unitUoms[$unitId][$uom] = bcadd($unitUoms[$unitId][$uom] ?? '0.00', $balance, 2);

            if (bccomp($balance, '50.00', 2) <= 0) {
                $stockLowAlertCount++;
                $unitMap[$unitId]['stock_low_count']++;
            }

            if (bccomp($balance, '150.00', 2) <= 0) {
                $lowStockPositions[] = [
                    'business_unit_id' => $unitId,
                    'business_unit_code' => $unitMap[$unitId]['code'],
                    'site' => (string) $row->site,
                    'warehouse' => (string) $row->warehouse,
                    'item_id' => $itemId,
                    'sku' => (string) $row->sku,
                    'name' => (string) $row->item_name,
                    'category' => (string) $row->category,
                    'uom' => $uom,
                    'balance' => $balance,
                    'estimated_value' => $estValue,
                    'severity' => bccomp($balance, '20.00', 2) <= 0 ? 'critical' : 'warning',
                ];
            }

            $cat = (string) $row->category;
            if (! isset($categoryMap[$cat])) {
                $categoryMap[$cat] = [
                    'category' => $cat,
                    'skus' => [],
                    'estimated_value' => '0.00',
                    'uoms' => [],
                ];
            }
            $categoryMap[$cat]['skus'][$itemId] = true;
            $categoryMap[$cat]['estimated_value'] = bcadd($categoryMap[$cat]['estimated_value'], $estValue, 2);
            $categoryMap[$cat]['uoms'][$uom] = bcadd($categoryMap[$cat]['uoms'][$uom] ?? '0.00', $balance, 2);

            $itemKey = "{$itemId}:{$uom}";
            if (! isset($itemTotals[$itemKey])) {
                $itemTotals[$itemKey] = [
                    'item_id' => $itemId,
                    'sku' => (string) $row->sku,
                    'name' => (string) $row->item_name,
                    'category' => $cat,
                    'uom' => $uom,
                    'total_qty' => '0.00',
                    'estimated_value' => '0.00',
                    'units' => [],
                ];
            }
            $itemTotals[$itemKey]['total_qty'] = bcadd($itemTotals[$itemKey]['total_qty'], $balance, 2);
            $itemTotals[$itemKey]['estimated_value'] = bcadd($itemTotals[$itemKey]['estimated_value'], $estValue, 2);
            $unitCode = $unitMap[$unitId]['code'];
            $itemTotals[$itemKey]['units'][$unitCode] = bcadd($itemTotals[$itemKey]['units'][$unitCode] ?? '0.00', $balance, 2);
        }

        foreach ($unitMap as $unitId => &$uData) {
            $uData['stock_sku_count'] = count($unitSkus[$unitId] ?? []);
            $uData['stock_warehouse_count'] = count($unitWarehouses[$unitId] ?? []);
            $uomList = [];
            foreach (($unitUoms[$unitId] ?? []) as $uom => $qty) {
                $uomList[] = ['uom' => $uom, 'qty' => $qty];
            }
            usort($uomList, fn (array $a, array $b): int => bccomp($b['qty'], $a['qty'], 2));
            $uData['stock_uom_summary'] = $uomList;
        }
        unset($uData);

        usort($lowStockPositions, fn (array $a, array $b): int => bccomp($a['balance'], $b['balance'], 2));
        $lowStockPositions = array_slice($lowStockPositions, 0, 8);

        $stockByCategory = array_values(array_map(function (array $entry): array {
            $uoms = [];
            foreach ($entry['uoms'] as $uom => $qty) {
                $uoms[] = ['uom' => $uom, 'qty' => $qty];
            }
            usort($uoms, fn (array $a, array $b): int => bccomp($b['qty'], $a['qty'], 2));

            return [
                'category' => $entry['category'],
                'sku_count' => count($entry['skus']),
                'estimated_value' => $entry['estimated_value'],
                'uoms' => $uoms,
            ];
        }, $categoryMap));
        usort($stockByCategory, fn (array $a, array $b): int => bccomp($b['estimated_value'], $a['estimated_value'], 2));

        $topValueItems = array_values(array_map(function (array $entry): array {
            $unitBreakdown = [];
            foreach ($entry['units'] as $code => $qty) {
                $unitBreakdown[] = ['code' => $code, 'qty' => $qty];
            }
            usort($unitBreakdown, fn (array $a, array $b): int => bccomp($b['qty'], $a['qty'], 2));
            $entry['units'] = $unitBreakdown;

            return $entry;
        }, $itemTotals));
        usort($topValueItems, fn (array $a, array $b): int => bccomp($b['estimated_value'], $a['estimated_value'], 2));
        $topValueItems = array_slice($topValueItems, 0, 8);

        $stockTransfersPeriodCount = (int) DB::table('stock_transfers')
            ->whereBetween('date', [$periodStartStr, $periodEndStr])
            ->count();

        // --- 5. Closing Entries & Monthly Trend (selected period + up to 6-month trend) ---
        $trendWindowStart = $periodStart->subMonths(5)->startOfMonth();
        $trendWindowStartStr = $trendWindowStart->toDateString();

        $allPeriodDates = DB::table('closing_entries')
            ->select('entry_date')
            ->distinct()
            ->pluck('entry_date');

        $availablePeriodSet = [$today->format('Y-m') => true, $period => true];
        foreach ($allPeriodDates as $dt) {
            $ym = substr((string) $dt, 0, 7);
            if (preg_match('/^\d{4}-\d{2}$/', $ym)) {
                $availablePeriodSet[$ym] = true;
            }
        }
        $availablePeriods = array_keys($availablePeriodSet);
        rsort($availablePeriods);

        $closingRows = DB::table('closing_entries')
            ->whereBetween('entry_date', [$trendWindowStartStr, $periodEndStr])
            ->get(['business_unit_id', 'entry_date', 'kind', 'amount']);

        $closingSalesGross = '0.00';
        $closingPurchasesGross = '0.00';
        $closingCashIn = '0.00';
        $closingCashOut = '0.00';
        $monthlyBuckets = [];

        foreach ($closingRows as $row) {
            $unitId = (int) $row->business_unit_id;
            if (! isset($unitMap[$unitId])) {
                continue;
            }
            $ym = substr((string) $row->entry_date, 0, 7);
            $amt = self::decimal($row->amount);
            $kind = (string) $row->kind;

            if (! isset($monthlyBuckets[$ym])) {
                $monthlyBuckets[$ym] = self::emptyMonthBucket($ym);
            }
            match ($kind) {
                'AR_INVOICE' => $monthlyBuckets[$ym]['sales_gross'] = bcadd($monthlyBuckets[$ym]['sales_gross'], $amt, 2),
                'AR_CREDIT_NOTE' => $monthlyBuckets[$ym]['sales_gross'] = bcsub($monthlyBuckets[$ym]['sales_gross'], $amt, 2),
                'AP_INVOICE' => $monthlyBuckets[$ym]['purchases_gross'] = bcadd($monthlyBuckets[$ym]['purchases_gross'], $amt, 2),
                'AR_RECEIPT' => $monthlyBuckets[$ym]['cash_in'] = bcadd($monthlyBuckets[$ym]['cash_in'], $amt, 2),
                'AP_PAYMENT' => $monthlyBuckets[$ym]['cash_out'] = bcadd($monthlyBuckets[$ym]['cash_out'], $amt, 2),
                default => null,
            };

            if ($ym === $period) {
                match ($kind) {
                    'AR_INVOICE' => [
                        $closingSalesGross = bcadd($closingSalesGross, $amt, 2),
                        $unitMap[$unitId]['closing_sales_gross'] = bcadd($unitMap[$unitId]['closing_sales_gross'], $amt, 2),
                    ],
                    'AR_CREDIT_NOTE' => [
                        $closingSalesGross = bcsub($closingSalesGross, $amt, 2),
                        $unitMap[$unitId]['closing_sales_gross'] = bcsub($unitMap[$unitId]['closing_sales_gross'], $amt, 2),
                    ],
                    'AP_INVOICE' => [
                        $closingPurchasesGross = bcadd($closingPurchasesGross, $amt, 2),
                        $unitMap[$unitId]['closing_purchases_gross'] = bcadd($unitMap[$unitId]['closing_purchases_gross'], $amt, 2),
                    ],
                    'AR_RECEIPT' => [
                        $closingCashIn = bcadd($closingCashIn, $amt, 2),
                        $unitMap[$unitId]['closing_cash_in'] = bcadd($unitMap[$unitId]['closing_cash_in'], $amt, 2),
                    ],
                    'AP_PAYMENT' => [
                        $closingCashOut = bcadd($closingCashOut, $amt, 2),
                        $unitMap[$unitId]['closing_cash_out'] = bcadd($unitMap[$unitId]['closing_cash_out'], $amt, 2),
                    ],
                    default => null,
                };
            }
        }

        // --- 6. VAT (PPN) across PT for selected period + trend window ---
        $vatOutputTotal = '0.00';
        $vatInputCreditableTotal = '0.00';
        $vatInputTotal = '0.00';
        $vatUnclassifiedTotal = 0;

        $salesVatRows = DB::table('sales_invoices')
            ->whereBetween(DB::raw('COALESCE(tax_invoice_date, date)'), [$trendWindowStartStr, $periodEndStr])
            ->get(['business_unit_id', 'date', 'tax_invoice_date', 'tax_amount']);

        foreach ($salesVatRows as $row) {
            $unitId = (int) $row->business_unit_id;
            if (! isset($unitMap[$unitId])) {
                continue;
            }
            $taxDate = (string) ($row->tax_invoice_date ?: $row->date);
            $ym = substr($taxDate, 0, 7);
            if (! isset($monthlyBuckets[$ym])) {
                $monthlyBuckets[$ym] = self::emptyMonthBucket($ym);
            }
            if ($row->tax_amount !== null) {
                $tax = self::decimal($row->tax_amount);
                $monthlyBuckets[$ym]['vat_output'] = bcadd($monthlyBuckets[$ym]['vat_output'], $tax, 2);
                if ($ym === $period) {
                    $vatOutputTotal = bcadd($vatOutputTotal, $tax, 2);
                    $unitMap[$unitId]['vat_output'] = bcadd($unitMap[$unitId]['vat_output'], $tax, 2);
                }
            } elseif ($ym === $period) {
                $vatUnclassifiedTotal++;
                $unitMap[$unitId]['vat_unclassified_invoices']++;
            }
        }

        $creditNoteVatRows = DB::table('sales_credit_notes')
            ->whereBetween('date', [$trendWindowStartStr, $periodEndStr])
            ->whereNotNull('tax_amount')
            ->get(['business_unit_id', 'date', 'tax_amount']);

        foreach ($creditNoteVatRows as $row) {
            $unitId = (int) $row->business_unit_id;
            if (! isset($unitMap[$unitId])) {
                continue;
            }
            $ym = substr((string) $row->date, 0, 7);
            if (! isset($monthlyBuckets[$ym])) {
                $monthlyBuckets[$ym] = self::emptyMonthBucket($ym);
            }
            $tax = self::decimal($row->tax_amount);
            $monthlyBuckets[$ym]['vat_output'] = bcsub($monthlyBuckets[$ym]['vat_output'], $tax, 2);
            if ($ym === $period) {
                $vatOutputTotal = bcsub($vatOutputTotal, $tax, 2);
                $unitMap[$unitId]['vat_output'] = bcsub($unitMap[$unitId]['vat_output'], $tax, 2);
            }
        }

        $purchaseVatRows = DB::table('vendor_invoices')
            ->whereBetween(DB::raw('COALESCE(tax_invoice_date, invoice_date)'), [$trendWindowStartStr, $periodEndStr])
            ->get(['business_unit_id', 'invoice_date', 'tax_invoice_date', 'tax_amount', 'input_tax_creditable']);

        foreach ($purchaseVatRows as $row) {
            $unitId = (int) $row->business_unit_id;
            if (! isset($unitMap[$unitId])) {
                continue;
            }
            $taxDate = (string) ($row->tax_invoice_date ?: $row->invoice_date);
            $ym = substr($taxDate, 0, 7);
            if (! isset($monthlyBuckets[$ym])) {
                $monthlyBuckets[$ym] = self::emptyMonthBucket($ym);
            }
            if ($row->tax_amount !== null) {
                $tax = self::decimal($row->tax_amount);
                if ((bool) $row->input_tax_creditable) {
                    $monthlyBuckets[$ym]['vat_input_creditable'] = bcadd($monthlyBuckets[$ym]['vat_input_creditable'], $tax, 2);
                }
                if ($ym === $period) {
                    $vatInputTotal = bcadd($vatInputTotal, $tax, 2);
                    $unitMap[$unitId]['vat_input_total'] = bcadd($unitMap[$unitId]['vat_input_total'], $tax, 2);
                    if ((bool) $row->input_tax_creditable) {
                        $vatInputCreditableTotal = bcadd($vatInputCreditableTotal, $tax, 2);
                        $unitMap[$unitId]['vat_input_creditable'] = bcadd($unitMap[$unitId]['vat_input_creditable'], $tax, 2);
                    }
                }
            } elseif ($ym === $period) {
                $vatUnclassifiedTotal++;
                $unitMap[$unitId]['vat_unclassified_invoices']++;
            }
        }

        $creditNoteVatRows = DB::table('sales_credit_notes')
            ->whereBetween('date', [$trendWindowStartStr, $periodEndStr])
            ->whereNotNull('tax_amount')
            ->get(['business_unit_id', 'date', 'tax_amount']);

        foreach ($creditNoteVatRows as $row) {
            $unitId = (int) $row->business_unit_id;
            if (! isset($unitMap[$unitId])) {
                continue;
            }
            $ym = substr((string) $row->date, 0, 7);
            if (! isset($monthlyBuckets[$ym])) {
                $monthlyBuckets[$ym] = self::emptyMonthBucket($ym);
            }
            $tax = self::decimal($row->tax_amount);
            $monthlyBuckets[$ym]['vat_output'] = bcsub($monthlyBuckets[$ym]['vat_output'], $tax, 2);
            if ($ym === $period) {
                $vatOutputTotal = bcsub($vatOutputTotal, $tax, 2);
                $unitMap[$unitId]['vat_output'] = bcsub($unitMap[$unitId]['vat_output'], $tax, 2);
            }
        }

        // Compute derived net fields per PT
        foreach ($unitMap as &$uData) {
            $uData['net_ar_ap'] = bcsub($uData['ar_open'], $uData['ap_external_open'], 2);
            $uData['closing_net_cash'] = bcsub($uData['closing_cash_in'], $uData['closing_cash_out'], 2);
            $uData['vat_net'] = bcsub($uData['vat_output'], $uData['vat_input_creditable'], 2);
        }
        unset($uData);

        // Build ordered monthly trend from earliest active month in 6m window (min 3 months) up to selected period
        $activeMonths = array_keys($monthlyBuckets);
        sort($activeMonths);
        $minStart = $periodStart->subMonths(2)->startOfMonth();
        $firstActive = isset($activeMonths[0])
            ? CarbonImmutable::createFromFormat('!Y-m', $activeMonths[0], $tz)
            : $minStart;
        $cursor = $firstActive->lessThan($minStart) ? $firstActive : $minStart;
        if ($cursor->lessThan($trendWindowStart)) {
            $cursor = $trendWindowStart;
        }

        $monthlyTrend = [];
        while ($cursor->lessThanOrEqualTo($periodStart)) {
            $ym = $cursor->format('Y-m');
            $bucket = $monthlyBuckets[$ym] ?? self::emptyMonthBucket($ym);
            $bucket['net_cash'] = bcsub($bucket['cash_in'], $bucket['cash_out'], 2);
            $bucket['vat_net'] = bcsub($bucket['vat_output'], $bucket['vat_input_creditable'], 2);
            $monthlyTrend[] = $bucket;
            $cursor = $cursor->addMonth();
        }

        // --- 7. Group Hub-and-Spoke Flow (Sankey DAG: Vendor Eksternal -> Upstream -> Distribution -> Pelanggan Eksternal) ---
        $sankeyNodes = [];
        $sankeyLinkTotals = [];
        $addSankeyNode = function (string $name, string $category, string $color) use (&$sankeyNodes): void {
            if (! isset($sankeyNodes[$name])) {
                $sankeyNodes[$name] = ['name' => $name, 'category' => $category, 'color' => $color];
            }
        };
        $addSankeyLink = function (string $src, string $dst, float $val) use (&$sankeyLinkTotals): void {
            if ($val <= 0 || $src === $dst) {
                return;
            }
            $key = "{$src}=>{$dst}";
            $sankeyLinkTotals[$key] = round(($sankeyLinkTotals[$key] ?? 0.0) + $val, 2);
        };
        $unitLayer = static fn (array $u): int => strtoupper($u['type']) === 'DISTRIBUTION' ? 2 : 1;
        $unitColor = static fn (array $u): string => match (strtoupper($u['type'])) {
            'FARM' => 'chart-1',
            'RPA' => 'chart-6',
            'DISTRIBUTION' => 'chart-2',
            default => 'chart-3',
        };

        $poFlowRows = DB::table('purchase_orders')
            ->join('vendors', 'vendors.id', '=', 'purchase_orders.vendor_id')
            ->whereIn('purchase_orders.status', ['APPROVED', 'PARTIAL_RECEIVED', 'RECEIVED'])
            ->whereBetween('purchase_orders.order_date', [$trendWindowStartStr, $periodEndStr])
            ->get([
                'purchase_orders.business_unit_id',
                'purchase_orders.is_intercompany',
                'purchase_orders.total_amount',
                'vendors.linked_business_unit_id',
            ]);

        foreach ($poFlowRows as $po) {
            $buyer = $unitMap[(int) $po->business_unit_id] ?? null;
            $val = round((float) $po->total_amount, 2);
            if (! $buyer || $val <= 0) {
                continue;
            }
            if ((bool) $po->is_intercompany && $po->linked_business_unit_id) {
                $seller = $unitMap[(int) $po->linked_business_unit_id] ?? null;
                if ($seller && $unitLayer($seller) < $unitLayer($buyer)) {
                    $addSankeyNode($seller['code'], 'upstream', $unitColor($seller));
                    $addSankeyNode($buyer['code'], 'distribution', $unitColor($buyer));
                    $addSankeyLink($seller['code'], $buyer['code'], $val);
                }
            } elseif (! (bool) $po->is_intercompany) {
                $addSankeyNode('Vendor Eksternal', 'vendor', 'chart-4');
                $addSankeyNode($buyer['code'], $unitLayer($buyer) === 2 ? 'distribution' : 'upstream', $unitColor($buyer));
                $addSankeyLink('Vendor Eksternal', $buyer['code'], $val);
            }
        }

        $salesFlowRows = DB::table('sales_invoices')
            ->join('shipments', 'shipments.id', '=', 'sales_invoices.shipment_id')
            ->join('sales_orders', 'sales_orders.id', '=', 'shipments.sales_order_id')
            ->join('customers', 'customers.id', '=', 'sales_orders.customer_id')
            ->whereBetween('sales_invoices.date', [$trendWindowStartStr, $periodEndStr])
            ->get([
                'sales_invoices.business_unit_id',
                'sales_invoices.total_amount',
                'customers.is_internal',
                'customers.linked_business_unit_id',
            ]);

        foreach ($salesFlowRows as $sr) {
            $isInternal = (bool) $sr->is_internal || $sr->linked_business_unit_id !== null;
            if ($isInternal) {
                continue;
            }
            $seller = $unitMap[(int) $sr->business_unit_id] ?? null;
            $val = round((float) $sr->total_amount, 2);
            if (! $seller || $val <= 0) {
                continue;
            }
            $addSankeyNode($seller['code'], $unitLayer($seller) === 2 ? 'distribution' : 'upstream', $unitColor($seller));
            $addSankeyNode('Pelanggan Eksternal', 'customer', 'positive');
            $addSankeyLink($seller['code'], 'Pelanggan Eksternal', $val);
        }

        $sankeyLinks = [];
        foreach ($sankeyLinkTotals as $key => $val) {
            [$src, $dst] = explode('=>', $key, 2);
            $sankeyLinks[] = ['source' => $src, 'target' => $dst, 'value' => $val];
        }

        return [
            'period' => $period,
            'as_of' => $todayStr,
            'available_periods' => $availablePeriods,
            'kpis' => [
                'active_units' => count($unitMap),
                'ar_open_total' => $arOpenTotal,
                'ar_overdue_total' => $arOverdueTotal,
                'ar_open_count' => $arOpenCount,
                'ap_external_open_total' => $apExtOpenTotal,
                'ap_external_overdue_total' => $apExtOverdueTotal,
                'ap_intercompany_open_total' => $apIcOpenTotal,
                'ap_open_count' => $apExtOpenCount,
                'ap_intercompany_open_count' => $apIcOpenCount,
                'net_ar_ap_position' => bcsub($arOpenTotal, $apExtOpenTotal, 2),
                'pending_po_count' => $pendingPoCount,
                'pending_po_amount' => $pendingPoAmount,
                'pending_pr_count' => $pendingPrCount,
                'open_cpo_count' => $openCpoCount,
                'stock_estimated_value' => $stockEstimatedTotal,
                'stock_active_skus' => count($globalActiveSkus),
                'stock_warehouse_locations' => count($globalWarehouses),
                'stock_low_alert_count' => $stockLowAlertCount,
                'stock_transfers_period_count' => $stockTransfersPeriodCount,
                'closing_sales_gross' => $closingSalesGross,
                'closing_purchases_gross' => $closingPurchasesGross,
                'closing_cash_in' => $closingCashIn,
                'closing_cash_out' => $closingCashOut,
                'closing_net_cash' => bcsub($closingCashIn, $closingCashOut, 2),
                'vat_output' => $vatOutputTotal,
                'vat_input_creditable' => $vatInputCreditableTotal,
                'vat_input_total' => $vatInputTotal,
                'vat_net' => bcsub($vatOutputTotal, $vatInputCreditableTotal, 2),
                'vat_unclassified_invoices' => $vatUnclassifiedTotal,
            ],
            'units' => array_values($unitMap),
            'aging' => [
                'ar' => $arBuckets,
                'ap_external' => $apExtBuckets,
                'ap_intercompany' => $apIcBuckets,
            ],
            'monthly_trend' => $monthlyTrend,
            'stock' => [
                'by_category' => $stockByCategory,
                'low_stock_positions' => $lowStockPositions,
                'top_value_items' => $topValueItems,
            ],
            'group_flow_sankey' => [
                'nodes' => array_values($sankeyNodes),
                'links' => $sankeyLinks,
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    private static function emptyMonthBucket(string $period): array
    {
        return [
            'period' => $period,
            'sales_gross' => '0.00',
            'purchases_gross' => '0.00',
            'cash_in' => '0.00',
            'cash_out' => '0.00',
            'net_cash' => '0.00',
            'vat_output' => '0.00',
            'vat_input_creditable' => '0.00',
            'vat_net' => '0.00',
        ];
    }

    private static function decimal(mixed $value): string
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
