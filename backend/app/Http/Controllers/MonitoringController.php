<?php

namespace App\Http\Controllers;

use App\Http\Resources\ProcurementResource;
use App\Services\OwnerDashboardService;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class MonitoringController extends Controller
{
    public function aging(Request $request): JsonResponse
    {
        abort_unless($request->user()->hasHoldingAccess(), 403);

        [$query, $bucket, $bindings] = $this->agingBaseQuery($request);

        $totals = (clone $query)->selectRaw($bucket.' AS bucket, SUM(vendor_invoices.total_amount - vendor_invoices.paid_amount) AS balance', $bindings)
            ->groupBy('bucket')->pluck('balance', 'bucket');

        $rows = $query->join('business_units', 'business_units.id', '=', 'vendor_invoices.business_unit_id')
            ->join('vendors', 'vendors.id', '=', 'vendor_invoices.vendor_id')
            ->join('purchase_orders', 'purchase_orders.id', '=', 'vendor_invoices.purchase_order_id')
            ->select(
                'vendor_invoices.*',
                'business_units.name as business_unit_name',
                'business_units.code as business_unit_code',
                'vendors.name as vendor_name',
                'purchase_orders.po_number',
            )
            ->selectRaw($bucket.' AS bucket, vendor_invoices.total_amount - vendor_invoices.paid_amount AS balance', $bindings)
            ->orderBy('vendor_invoices.due_date')->orderBy('vendor_invoices.id')->paginate(25);

        return ProcurementResource::collection($rows)
            ->additional(['buckets' => array_map(fn (int $index): string => (string) ($totals[$index] ?? '0.00'), range(0, 3))])
            ->response();
    }

    public function exportAging(Request $request): StreamedResponse
    {
        abort_unless($request->user()->hasHoldingAccess(), 403);

        [$query, $bucket, $bindings, $filters] = $this->agingBaseQuery($request);
        $bucketNames = ['Overdue', 'Due 0-7 days', 'Due 8-14 days', 'Due >14 days'];

        $rows = $query->join('business_units', 'business_units.id', '=', 'vendor_invoices.business_unit_id')
            ->join('vendors', 'vendors.id', '=', 'vendor_invoices.vendor_id')
            ->join('purchase_orders', 'purchase_orders.id', '=', 'vendor_invoices.purchase_order_id')
            ->select(
                'vendor_invoices.invoice_number',
                'vendor_invoices.invoice_date',
                'vendor_invoices.due_date',
                'vendor_invoices.total_amount',
                'vendor_invoices.paid_amount',
                'vendor_invoices.payment_status',
                'business_units.code as business_unit_code',
                'business_units.name as business_unit_name',
                'vendors.name as vendor_name',
                'purchase_orders.po_number',
            )
            ->selectRaw($bucket.' AS bucket, vendor_invoices.total_amount - vendor_invoices.paid_amount AS balance', $bindings)
            ->orderBy('vendor_invoices.due_date')
            ->orderBy('vendor_invoices.id')
            ->get();

        $filename = 'ap-aging-'.$filters['flow'].'-'.now()->format('Ymd').'.csv';

        return response()->streamDownload(function () use ($rows, $bucketNames, $filters): void {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'Flow',
                'PT Code',
                'Business Unit',
                'Vendor',
                'PO Number',
                'Invoice Number',
                'Invoice Date',
                'Due Date',
                'Aging Bucket',
                'Payment Status',
                'Invoiced Amount',
                'Paid Amount',
                'Outstanding Balance',
            ]);
            foreach ($rows as $row) {
                fputcsv($out, [
                    $filters['flow'] === 'intercompany' ? 'Intercompany' : 'Real Cash Out',
                    $row->business_unit_code,
                    $row->business_unit_name,
                    $row->vendor_name,
                    $row->po_number,
                    $row->invoice_number,
                    $row->invoice_date,
                    $row->due_date,
                    $bucketNames[(int) $row->bucket] ?? '',
                    $row->payment_status,
                    (string) $row->total_amount,
                    (string) $row->paid_amount,
                    (string) $row->balance,
                ]);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function owner(Request $request, OwnerDashboardService $service): JsonResponse
    {
        abort_unless($request->user()->canAccessOwnerDashboard(), 403);

        $filters = $request->validate([
            'period' => ['nullable', 'date_format:Y-m'],
        ]);

        return response()->json($service->build($filters['period'] ?? null));
    }

    public function summary(Request $request): JsonResponse
    {
        abort_unless($request->user()->hasHoldingAccess(), 403);

        $today = CarbonImmutable::today(config('app.timezone'));
        $monthStart = $today->startOfMonth()->toDateString();
        $monthEnd = $today->endOfMonth()->toDateString();

        $units = DB::table('business_units')->where('is_active', true)->orderBy('code')->get(['id', 'code', 'name']);
        $spendRows = DB::table('purchase_orders')
            ->whereIn('status', ['APPROVED', 'PARTIAL_RECEIVED', 'RECEIVED'])
            ->whereBetween('order_date', [$monthStart, $monthEnd])
            ->selectRaw('business_unit_id, SUM(CASE WHEN is_intercompany = 0 THEN total_amount ELSE 0 END) as external_total, SUM(CASE WHEN is_intercompany = 1 THEN total_amount ELSE 0 END) as intercompany_total')
            ->groupBy('business_unit_id')
            ->get()
            ->keyBy('business_unit_id');

        $spendByUnit = $units->map(fn (object $unit): array => [
            'business_unit_id' => $unit->id,
            'code' => $unit->code,
            'name' => $unit->name,
            'external' => (string) ($spendRows[$unit->id]->external_total ?? '0.00'),
            'intercompany' => (string) ($spendRows[$unit->id]->intercompany_total ?? '0.00'),
        ])->values();

        $topVendors = DB::table('vendor_invoices')
            ->join('vendors', 'vendors.id', '=', 'vendor_invoices.vendor_id')
            ->where('vendor_invoices.is_intercompany', false)
            ->select('vendors.id', 'vendors.name')
            ->selectRaw('SUM(vendor_invoices.total_amount) as invoiced_total, SUM(vendor_invoices.total_amount - vendor_invoices.paid_amount) as outstanding_total')
            ->groupBy('vendors.id', 'vendors.name')
            ->orderByDesc('invoiced_total')
            ->limit(5)
            ->get()
            ->map(fn (object $row): array => [
                'id' => $row->id,
                'name' => $row->name,
                'invoiced_total' => (string) $row->invoiced_total,
                'outstanding_total' => (string) $row->outstanding_total,
            ]);

        return response()->json([
            'month_label' => $today->format('F Y'),
            'spend_by_unit' => $spendByUnit,
            'top_external_vendors' => $topVendors,
        ]);
    }

    public function pendingApprovals(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasFullAccess() || $user->role === 'APPROVER', 403);

        $rows = DB::table('purchase_orders')
            ->join('business_units', 'business_units.id', '=', 'purchase_orders.business_unit_id')
            ->join('vendors', 'vendors.id', '=', 'purchase_orders.vendor_id')
            ->join('users', 'users.id', '=', 'purchase_orders.created_by')
            ->where('purchase_orders.status', 'PENDING_APPROVAL')
            ->when(! $user->hasFullAccess(), fn ($query) => $query->where('purchase_orders.business_unit_id', $user->business_unit_id))
            ->orderBy('purchase_orders.order_date')
            ->orderBy('purchase_orders.id')
            ->limit(20)
            ->get([
                'purchase_orders.id',
                'purchase_orders.business_unit_id',
                'purchase_orders.po_number',
                'purchase_orders.order_date',
                'purchase_orders.total_amount',
                'purchase_orders.is_intercompany',
                'purchase_orders.approval_count',
                'purchase_orders.required_approvals',
                'business_units.code as business_unit_code',
                'business_units.name as business_unit_name',
                'vendors.name as vendor_name',
                'users.name as creator_name',
            ])
            ->map(function (object $row): object {
                $row->total_amount = (string) $row->total_amount;
                $row->is_intercompany = (bool) $row->is_intercompany;

                return $row;
            });

        return response()->json(['data' => $rows]);
    }

    public function archive(Request $request): AnonymousResourceCollection
    {
        abort_unless($request->user()->hasHoldingAccess(), 403);
        $filters = $request->validate(['search' => ['nullable', 'string', 'max:100']]);

        return ProcurementResource::collection(DB::table('legacy_purchase_orders')
            ->when($filters['search'] ?? null, function ($query, $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->whereLike('legacy_po_number', "%{$search}%")->orWhereLike('vendor_name', "%{$search}%");
                });
            })->latest('po_date')->latest('id')->paginate(25));
    }

    public function archiveTemplate(Request $request): StreamedResponse
    {
        abort_unless($request->user()->hasHoldingAccess(), 403);

        return response()->streamDownload(function (): void {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['business_unit_name', 'legacy_po_number', 'vendor_name', 'po_date', 'total_amount', 'status_note']);
            fputcsv($out, ['PT Bangkit Setia Sentosa Primatama', 'MAC-BSSP-2026-0999', 'PT Sumber Pakan Nusantara', '2026-10-15', '125000000.00', 'Closed / Lunas']);
            fclose($out);
        }, 'legacy-po-import-template.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function importArchive(Request $request): JsonResponse
    {
        abort_unless($request->user()->hasHoldingAccess(), 403);
        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:5120'],
        ]);

        $handle = fopen($request->file('file')->getRealPath(), 'r');
        abort_if($handle === false, 422, 'Could not read the uploaded CSV file.');

        $header = fgetcsv($handle);
        if (! is_array($header)) {
            fclose($handle);
            throw ValidationException::withMessages(['file' => 'The CSV file is empty.']);
        }

        $header[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) $header[0]);
        $columns = array_map(fn ($col) => strtolower(trim((string) $col)), $header);
        $required = ['business_unit_name', 'legacy_po_number', 'vendor_name'];
        foreach ($required as $col) {
            if (! in_array($col, $columns, true)) {
                fclose($handle);
                throw ValidationException::withMessages(['file' => "Missing required CSV column: {$col}."]);
            }
        }

        $rows = [];
        $skipped = 0;
        $lineNo = 1;
        while (($raw = fgetcsv($handle)) !== false) {
            $lineNo++;
            if ($raw === [null] || count(array_filter($raw, fn ($val) => trim((string) $val) !== '')) === 0) {
                continue;
            }
            $assoc = [];
            foreach ($columns as $idx => $name) {
                $assoc[$name] = isset($raw[$idx]) ? trim((string) $raw[$idx]) : '';
            }
            if ($assoc['business_unit_name'] === '' || $assoc['legacy_po_number'] === '' || $assoc['vendor_name'] === '') {
                fclose($handle);
                throw ValidationException::withMessages(['file' => "Row {$lineNo} is missing business_unit_name, legacy_po_number, or vendor_name."]);
            }
            $poDate = ($assoc['po_date'] ?? '') !== '' ? $assoc['po_date'] : null;
            if ($poDate !== null && ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $poDate)) {
                fclose($handle);
                throw ValidationException::withMessages(['file' => "Row {$lineNo} has invalid po_date format (expected YYYY-MM-DD)."]);
            }
            $amountRaw = str_replace([',', ' '], '', $assoc['total_amount'] ?? '');
            $amount = $amountRaw !== '' ? $amountRaw : null;
            if ($amount !== null && ! preg_match('/^\d{1,13}(?:\.\d{1,2})?$/', $amount)) {
                fclose($handle);
                throw ValidationException::withMessages(['file' => "Row {$lineNo} has invalid total_amount value."]);
            }

            $rows[] = [
                'business_unit_name' => mb_substr($assoc['business_unit_name'], 0, 100),
                'legacy_po_number' => mb_substr($assoc['legacy_po_number'], 0, 100),
                'vendor_name' => mb_substr($assoc['vendor_name'], 0, 150),
                'po_date' => $poDate,
                'total_amount' => $amount,
                'status_note' => ($assoc['status_note'] ?? '') !== '' ? mb_substr($assoc['status_note'], 0, 100) : null,
                'raw_payload' => json_encode($assoc, JSON_THROW_ON_ERROR),
            ];

            if (count($rows) > 1000) {
                fclose($handle);
                throw ValidationException::withMessages(['file' => 'A single import supports up to 1,000 rows.']);
            }
        }
        fclose($handle);

        $imported = 0;
        $now = now();
        DB::transaction(function () use ($rows, $now, &$imported, &$skipped): void {
            foreach ($rows as $row) {
                if (DB::table('legacy_purchase_orders')->where('legacy_po_number', $row['legacy_po_number'])->exists()) {
                    $skipped++;

                    continue;
                }
                DB::table('legacy_purchase_orders')->insert([...$row, 'imported_at' => $now]);
                $imported++;
            }
        });

        return response()->json([
            'data' => [
                'imported' => $imported,
                'skipped' => $skipped,
            ],
        ], 201);
    }

    public function leads(Request $request): AnonymousResourceCollection
    {
        abort_unless($request->user()->hasHoldingAccess(), 403);
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'product' => ['nullable', Rule::in(['LIVE_BIRD', 'SBB', 'SBL', 'OTHER'])],
        ]);

        return ProcurementResource::collection(DB::table('leads')
            ->when($filters['product'] ?? null, fn ($query, $product) => $query->where('product', $product))
            ->when($filters['search'] ?? null, function ($query, $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->whereLike('name', "%{$search}%")
                        ->orWhereLike('company', "%{$search}%")
                        ->orWhereLike('email', "%{$search}%");
                });
            })->latest('created_at')->latest('id')->paginate(25));
    }

    /**
     * @return array{0: Builder, 1: string, 2: array<int, string>, 3: array<string, mixed>}
     */
    private function agingBaseQuery(Request $request): array
    {
        $filters = $request->validate([
            'business_unit_id' => ['nullable', 'integer', 'exists:business_units,id'],
            'flow' => ['required', Rule::in(['external', 'intercompany'])],
        ]);
        $today = CarbonImmutable::today(config('app.timezone'));
        $soon = $today->addDays(7)->toDateString();
        $later = $today->addDays(14)->toDateString();
        $bucket = 'CASE WHEN vendor_invoices.due_date < ? THEN 0 WHEN vendor_invoices.due_date <= ? THEN 1 WHEN vendor_invoices.due_date <= ? THEN 2 ELSE 3 END';
        $bindings = [$today->toDateString(), $soon, $later];

        $query = DB::table('vendor_invoices')->whereIn('vendor_invoices.payment_status', ['UNPAID', 'PARTIAL'])
            ->where('vendor_invoices.is_intercompany', $filters['flow'] === 'intercompany')
            ->when($filters['business_unit_id'] ?? null, fn ($query, $unit) => $query->where('vendor_invoices.business_unit_id', $unit));

        return [$query, $bucket, $bindings, $filters];
    }
}
