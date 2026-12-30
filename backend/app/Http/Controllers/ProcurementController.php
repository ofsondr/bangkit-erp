<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProcurementRequest;
use App\Http\Resources\ProcurementResource;
use App\Services\ItemClassification;
use App\Services\Procurement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class ProcurementController extends Controller
{
    public function __construct(private Procurement $procurement) {}

    public function masterData(Request $request): JsonResponse
    {
        $unit = $this->unit($request);
        $vendors = DB::table('vendors')->where('is_active', true)
            ->where(function ($query) use ($unit): void {
                $query->where('is_internal', false);
                if ($unit->type === 'DISTRIBUTION') {
                    $query->orWhereIn('linked_business_unit_id', DB::table('business_units')
                        ->where('is_active', true)->whereIn('type', ['FARM', 'RPA'])->select('id'));
                }
            });

        $scope = strtolower(trim((string) $request->query('scope', '')));
        $itemsQuery = DB::table('items')->where('is_active', true);

        if ($scope === 'sales') {
            $itemsQuery
                ->where('item_type', ItemClassification::SALES_GOODS)
                ->where('is_sellable', true);
        } elseif ($scope === 'purchasing') {
            $itemsQuery->where('is_purchasable', true);
        }

        $items = $itemsQuery
            ->orderBy('name')
            ->get(['id', 'sku', 'name', 'category', 'item_type', 'is_sellable', 'is_purchasable', 'tax_code', 'default_uom'])
            ->map(function (object $row): object {
                $row->is_sellable = (bool) $row->is_sellable;
                $row->is_purchasable = (bool) $row->is_purchasable;

                return $row;
            });

        return response()->json([
            'vendors' => $vendors->orderBy('name')->get(['id', 'code', 'name', 'npwp', 'is_pkp', 'default_tax_code', 'is_internal']),
            'items' => $items,
            'payment_terms' => DB::table('payment_terms')->orderBy('days')->get(['id', 'name', 'days']),
        ]);
    }

    public function orders(Request $request): AnonymousResourceCollection
    {
        return ProcurementResource::collection($this->filteredOrdersQuery($request)
            ->latest('purchase_orders.id')
            ->paginate(25));
    }

    public function exportOrders(Request $request): StreamedResponse
    {
        $unit = $this->unit($request);
        $rows = $this->filteredOrdersQuery($request)
            ->join('payment_terms', 'payment_terms.id', '=', 'purchase_orders.payment_term_id')
            ->addSelect('payment_terms.name as payment_term_name')
            ->latest('purchase_orders.id')
            ->get();

        $filename = 'purchase-orders-'.strtolower($unit->code).'-'.now()->format('Ymd').'.csv';

        return response()->streamDownload(function () use ($rows, $unit): void {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'Business Unit',
                'PO Number',
                'Legacy Ref',
                'Order Date',
                'Expected Delivery',
                'Vendor',
                'Type',
                'Payment Terms',
                'Status',
                'Subtotal',
                'Tax',
                'Total Amount',
                'Notes',
            ]);
            foreach ($rows as $row) {
                fputcsv($out, [
                    $unit->name,
                    $row->po_number,
                    $row->legacy_po_ref ?? '',
                    $row->order_date,
                    $row->expected_delivery_date ?? '',
                    $row->vendor_name,
                    $row->is_intercompany ? 'Intercompany' : 'External',
                    $row->payment_term_name,
                    $row->status,
                    (string) $row->subtotal,
                    (string) $row->tax_amount,
                    (string) $row->total_amount,
                    $row->notes ?? '',
                ]);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function showOrder(Request $request, int $order): ProcurementResource
    {
        $unit = $this->unit($request);
        $record = $this->procurement->orders($unit)->find($order);
        abort_unless($record, 404);

        $record->items = $this->procurement->orderItems($order);
        $record->vendor = DB::table('vendors')->select('name', 'address', 'npwp')->find($record->vendor_id);
        $bu = DB::table('business_units')->select('id', 'name', 'address', 'npwp', 'logo_path')->find($unit->id);
        if ($bu) {
            $bu->logo_path = $bu->logo_path ? "/api/v1/business-units/{$bu->id}/logo" : null;
        }
        $record->business_unit = $bu;
        $record->payment_term = DB::table('payment_terms')->select('name', 'days')->find($record->payment_term_id);
        $record->creator_name = DB::table('users')->where('id', $record->created_by)->value('name');
        $record->approver_name = $record->approved_by
            ? DB::table('users')->where('id', $record->approved_by)->value('name')
            : null;
        $record->purchase_request_number = $record->purchase_request_id
            ? DB::table('purchase_requests')->where('id', $record->purchase_request_id)->value('pr_number')
            : null;
        $record->receipts = DB::table('goods_receipts')->where('business_unit_id', $unit->id)->where('purchase_order_id', $order)->orderBy('id')->get();
        $record->invoices = ProcurementResource::collection(DB::table('vendor_invoices')
            ->where('business_unit_id', $unit->id)->where('purchase_order_id', $order)->orderBy('id')->get()
            ->each(function (object $invoice) use ($unit): void {
                $invoice->has_attachment = $invoice->attachment_path !== null;
                $invoice->input_tax_creditable = (bool) $invoice->input_tax_creditable;
                $invoice->is_advance = (bool) ($invoice->is_advance ?? false);
                $invoice->payments = ProcurementResource::collection(DB::table('payments')
                    ->where('business_unit_id', $unit->id)->where('vendor_invoice_id', $invoice->id)->orderBy('id')->get()
                    ->each(function (object $payment): void {
                        $payment->has_proof = $payment->proof_path !== null;
                        $payment->is_advance = (bool) $payment->is_advance;
                    }));
            }));
        $record->audit_logs = DB::table('audit_logs')
            ->leftJoin('users', 'users.id', '=', 'audit_logs.user_id')
            ->where('audit_logs.business_unit_id', $unit->id)
            ->where('audit_logs.auditable_type', 'PurchaseOrder')
            ->where('audit_logs.auditable_id', $order)
            ->orderBy('audit_logs.id')
            ->get(['audit_logs.id', 'audit_logs.action', 'audit_logs.created_at', 'users.name as actor_name']);

        return new ProcurementResource($record);
    }

    public function inbox(Request $request): AnonymousResourceCollection
    {
        return ProcurementResource::collection($this->inboxOrders($request)->latest('purchase_orders.id')->paginate(25));
    }

    public function showInbox(Request $request, int $order): ProcurementResource
    {
        $record = $this->inboxOrders($request)->where('purchase_orders.id', $order)->first();
        abort_unless($record, 404);
        $record->items = $this->procurement->orderItems($order);

        return new ProcurementResource($record);
    }

    public function requests(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'status' => ['nullable', 'in:DRAFT,SUBMITTED,APPROVED,REJECTED,CONVERTED'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $itemCounts = DB::table('purchase_request_items')
            ->selectRaw('purchase_request_id, COUNT(*) as items_count')
            ->groupBy('purchase_request_id');

        return ProcurementResource::collection(DB::table('purchase_requests')
            ->join('users', 'users.id', '=', 'purchase_requests.requested_by')
            ->leftJoinSub($itemCounts, 'counts', 'counts.purchase_request_id', '=', 'purchase_requests.id')
            ->where('purchase_requests.business_unit_id', $this->unit($request)->id)
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('purchase_requests.status', $status))
            ->select('purchase_requests.*', 'users.name as requester_name')
            ->selectRaw('COALESCE(counts.items_count, 0) as items_count')
            ->latest('purchase_requests.id')
            ->paginate($filters['per_page'] ?? 25));
    }

    public function showRequest(Request $request, int $purchaseRequest): ProcurementResource
    {
        $unit = $this->unit($request);
        $record = DB::table('purchase_requests')
            ->join('users', 'users.id', '=', 'purchase_requests.requested_by')
            ->where('purchase_requests.business_unit_id', $unit->id)
            ->where('purchase_requests.id', $purchaseRequest)
            ->select('purchase_requests.*', 'users.name as requester_name')
            ->first();
        abort_unless($record, 404);

        $record->items = DB::table('purchase_request_items as line')
            ->join('items', 'items.id', '=', 'line.item_id')
            ->where('line.purchase_request_id', $purchaseRequest)
            ->orderBy('line.id')
            ->get(['line.id', 'line.item_id', 'items.sku', 'items.name as item_name', 'line.qty', 'line.uom', 'line.notes'])
            ->each(function (object $line): void {
                $line->qty = (string) $line->qty;
            })->all();

        return new ProcurementResource($record);
    }

    public function storeRequest(ProcurementRequest $request): JsonResponse
    {
        $this->authorizeRole($request, ['ADMIN_UNIT']);

        return $this->created($this->procurement->createRequest($this->unit($request), $request->user(), $request->validated()));
    }

    public function transitionRequest(ProcurementRequest $request, int $purchaseRequest): JsonResponse
    {
        $action = $request->validated('action');
        $this->authorizeTransition($request, $action);
        $this->procurement->transitionRequest($this->unit($request), $purchaseRequest, $action);

        return response()->json(['data' => ['id' => $purchaseRequest]]);
    }

    public function storeOrder(ProcurementRequest $request): JsonResponse
    {
        $this->authorizeRole($request, ['ADMIN_UNIT']);

        return $this->created($this->procurement->createOrder($this->unit($request), $request->user(), $request->validated()));
    }

    public function updateOrder(ProcurementRequest $request, int $order): JsonResponse
    {
        $this->authorizeRole($request, ['ADMIN_UNIT']);
        $validated = $request->validated();
        $resubmit = (bool) ($validated['resubmit'] ?? false);
        $this->procurement->reviseOrder($this->unit($request), $request->user(), $order, $validated, $resubmit);

        return response()->json(['data' => ['id' => $order]]);
    }

    public function transitionOrder(ProcurementRequest $request, int $order): JsonResponse
    {
        $action = $request->validated('action');
        $reason = $request->validated('reason');
        $this->authorizeTransition($request, $action);
        $this->procurement->transitionOrder($this->unit($request), $request->user(), $order, $action, $reason);

        return response()->json(['data' => ['id' => $order]]);
    }

    public function storeReceipt(ProcurementRequest $request, int $order): JsonResponse
    {
        $this->authorizeRole($request, ['ADMIN_UNIT']);

        return $this->created($this->procurement->receive($this->unit($request), $request->user(), $order, $request->validated()));
    }

    public function storeInvoice(ProcurementRequest $request, int $order): JsonResponse
    {
        $this->authorizeRole($request, ['ADMIN_UNIT', 'FINANCE_HOLDING']);

        return $this->withUpload(
            $request,
            'attachment',
            'attachment_path',
            fn (array $data) => $this->procurement->invoice($this->unit($request), $order, $data, true, $request->user())
        );
    }

    public function storePayment(ProcurementRequest $request, int $invoice): JsonResponse
    {
        $this->authorizeRole($request, ['ADMIN_UNIT', 'FINANCE_HOLDING']);

        return $this->withUpload($request, 'proof', 'proof_path', fn (array $data) => $this->procurement->pay($this->unit($request), $request->user(), $invoice, $data));
    }

    public function invoiceAttachment(Request $request, int $invoice)
    {
        return $this->download($request, 'vendor_invoices', $invoice, 'attachment_path');
    }

    public function paymentProof(Request $request, int $payment)
    {
        return $this->download($request, 'payments', $payment, 'proof_path');
    }

    private function filteredOrdersQuery(Request $request)
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:DRAFT,PENDING_APPROVAL,APPROVED,REJECTED,PARTIAL_RECEIVED,RECEIVED,CANCELLED'],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d'],
        ]);

        return $this->procurement->orders($this->unit($request))
            ->join('vendors', 'vendors.id', '=', 'purchase_orders.vendor_id')
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('purchase_orders.status', $status))
            ->when($filters['date_from'] ?? null, fn ($query, $from) => $query->where('purchase_orders.order_date', '>=', $from))
            ->when($filters['date_to'] ?? null, fn ($query, $to) => $query->where('purchase_orders.order_date', '<=', $to))
            ->when($filters['search'] ?? null, function ($query, $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->whereLike('purchase_orders.po_number', "%{$search}%")
                        ->orWhereLike('vendors.name', "%{$search}%")
                        ->orWhereLike('purchase_orders.legacy_po_ref', "%{$search}%");
                });
            })
            ->select('purchase_orders.*', 'vendors.name as vendor_name');
    }

    private function inboxOrders(Request $request)
    {
        return DB::table('purchase_orders')
            ->join('vendors', 'vendors.id', '=', 'purchase_orders.vendor_id')
            ->join('business_units as buyer', 'buyer.id', '=', 'purchase_orders.business_unit_id')
            ->where('purchase_orders.is_intercompany', true)
            ->where('vendors.linked_business_unit_id', $this->unit($request)->id)
            ->whereIn('purchase_orders.status', ['APPROVED', 'PARTIAL_RECEIVED', 'RECEIVED'])
            ->select('purchase_orders.id', 'po_number', 'order_date', 'expected_delivery_date', 'status', 'subtotal', 'tax_amount', 'total_amount', 'notes', 'buyer.name as buyer_name');
    }

    private function authorizeTransition(Request $request, string $action): void
    {
        $this->authorizeRole($request, in_array($action, ['approve', 'reject'], true)
            ? ['APPROVER']
            : ['ADMIN_UNIT']);
    }

    private function authorizeRole(Request $request, array $roles): void
    {
        $user = $request->user();
        abort_unless($user->hasFullAccess() || in_array($user->role, $roles, true), 403);
    }

    private function unit(Request $request): object
    {
        return $request->attributes->get('businessUnit');
    }

    private function created(int $id): JsonResponse
    {
        return response()->json(['data' => ['id' => $id]], 201);
    }

    private function withUpload(ProcurementRequest $request, string $field, string $column, callable $store): JsonResponse
    {
        $data = $request->safe()->except($field);
        $path = null;

        if ($request->hasFile($field)) {
            $path = $request->file($field)->store($field, 'local');
            abort_if($path === false, 500, 'The attachment could not be saved.');
            $data[$column] = $path;
        }

        try {
            return $this->created($store($data));
        } catch (Throwable $exception) {
            if ($path) {
                Storage::disk('local')->delete($path);
            }

            throw $exception;
        }
    }

    private function download(Request $request, string $table, int $id, string $column)
    {
        $path = DB::table($table)->where('business_unit_id', $this->unit($request)->id)->where('id', $id)->value($column);
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->download($path);
    }
}
