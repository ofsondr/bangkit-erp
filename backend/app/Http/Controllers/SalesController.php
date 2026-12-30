<?php

namespace App\Http\Controllers;

use App\Http\Requests\SalesRequest;
use App\Http\Resources\ProcurementResource;
use App\Services\Sales;
use Brick\Math\BigDecimal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;

class SalesController extends Controller
{
    public function store(SalesRequest $request, Sales $sales, ?int $id = null)
    {
        if ($request->route()->getName() === 'customer' && $request->boolean('is_internal') && ! $request->user()->hasFullAccess()) {
            abort(403, 'Pelanggan internal antar-PT hanya dapat dibuat oleh administrator Holding.');
        }

        $doc = $sales->post($request->attributes->get('businessUnit'), $request->user()->id, $request->route()->getName(), $request->validated(), $id);

        return (new ProcurementResource($doc))->response()->setStatusCode(201);
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $table = $request->route()->getName();
        $unit = $request->attributes->get('businessUnit')->id;

        if ($table === 'sales_orders') {
            $query = DB::table('sales_orders')
                ->leftJoin('customer_purchase_orders as cpo', function ($join) use ($unit): void {
                    $join->on('cpo.id', '=', 'sales_orders.customer_purchase_order_id')
                        ->where('cpo.business_unit_id', '=', $unit);
                })
                ->leftJoin('purchase_orders as po', 'po.id', '=', 'sales_orders.purchase_order_id')
                ->where('sales_orders.business_unit_id', $unit)
                ->select([
                    'sales_orders.*',
                    'cpo.po_number as customer_po_number',
                    'cpo.date as customer_po_date',
                    'cpo.requested_delivery_date as customer_po_requested_delivery_date',
                    'cpo.status as customer_po_status',
                    'po.po_number as intercompany_po_number',
                ])
                ->orderByDesc('sales_orders.id');

            return ProcurementResource::collection($query->paginate(50));
        }

        return ProcurementResource::collection(
            DB::table($table)->where('business_unit_id', $unit)->orderByDesc('id')->paginate(50)
        );
    }

    public function order(Request $request, int $id): ProcurementResource
    {
        $unit = $request->attributes->get('businessUnit')->id;
        $doc = DB::table('sales_orders')
            ->leftJoin('customer_purchase_orders as cpo', function ($join) use ($unit): void {
                $join->on('cpo.id', '=', 'sales_orders.customer_purchase_order_id')
                    ->where('cpo.business_unit_id', '=', $unit);
            })
            ->leftJoin('purchase_orders as po', 'po.id', '=', 'sales_orders.purchase_order_id')
            ->where('sales_orders.business_unit_id', $unit)
            ->where('sales_orders.id', $id)
            ->select([
                'sales_orders.*',
                'cpo.po_number as customer_po_number',
                'cpo.date as customer_po_date',
                'cpo.requested_delivery_date as customer_po_requested_delivery_date',
                'cpo.status as customer_po_status',
                'po.po_number as intercompany_po_number',
            ])
            ->first();
        abort_unless($doc, 404);

        $shippedByLine = DB::table('shipment_items')
            ->where('business_unit_id', $unit)
            ->whereIn('sales_order_item_id', DB::table('sales_order_items')->where('sales_order_id', $id)->select('id'))
            ->selectRaw('sales_order_item_id, COALESCE(SUM(qty), 0) AS qty')
            ->groupBy('sales_order_item_id')
            ->pluck('qty', 'sales_order_item_id');

        $returnedByLine = DB::table('sales_return_items')
            ->where('business_unit_id', $unit)
            ->whereIn('sales_order_item_id', DB::table('sales_order_items')->where('sales_order_id', $id)->select('id'))
            ->selectRaw('sales_order_item_id, COALESCE(SUM(qty), 0) AS qty')
            ->groupBy('sales_order_item_id')
            ->pluck('qty', 'sales_order_item_id');

        $items = DB::table('sales_order_items')
            ->where('business_unit_id', $unit)
            ->where('sales_order_id', $id)
            ->orderBy('id')
            ->get()
            ->map(function (object $line) use ($shippedByLine, $returnedByLine): object {
                $ordered = bcadd((string) $line->qty, '0', 2);
                $shipped = bcadd((string) ($shippedByLine[$line->id] ?? '0'), '0', 2);
                $returned = bcadd((string) ($returnedByLine[$line->id] ?? '0'), '0', 2);
                $remaining = bcsub($ordered, $shipped, 2);
                $line->qty_shipped = $shipped;
                $line->qty_returned = $returned;
                $line->qty_remaining = bccomp($remaining, '0.00', 2) > 0 ? $remaining : '0.00';

                return $line;
            });

        $doc->items = ProcurementResource::collection($items);

        $shipments = DB::table('shipments')
            ->where('business_unit_id', $unit)
            ->where('sales_order_id', $id)
            ->orderBy('id')
            ->get();
        $shipmentIds = $shipments->pluck('id');
        $shipItemsGrouped = DB::table('shipment_items')
            ->whereIn('shipment_id', $shipmentIds)
            ->orderBy('id')
            ->get()
            ->groupBy('shipment_id');
        foreach ($shipments as $s) {
            $s->items = ($shipItemsGrouped->get($s->id) ?? collect())->values()->all();
        }
        $doc->shipments = ProcurementResource::collection($shipments);

        $returns = DB::table('sales_returns')
            ->where('business_unit_id', $unit)
            ->whereIn('shipment_id', $shipmentIds)
            ->orderBy('id')
            ->get();
        $returnItemsGrouped = DB::table('sales_return_items')
            ->whereIn('sales_return_id', $returns->pluck('id'))
            ->orderBy('id')
            ->get()
            ->groupBy('sales_return_id');
        foreach ($returns as $r) {
            $r->items = ($returnItemsGrouped->get($r->id) ?? collect())->values()->all();
        }
        $doc->sales_returns = ProcurementResource::collection($returns);

        $invoices = DB::table('sales_invoices')
            ->where('business_unit_id', $unit)
            ->whereIn('shipment_id', $shipmentIds)
            ->orderBy('id')
            ->get();
        $doc->sales_invoices = ProcurementResource::collection($invoices);

        $creditNotes = DB::table('sales_credit_notes')
            ->where('business_unit_id', $unit)
            ->whereIn('sales_invoice_id', $invoices->pluck('id'))
            ->orderBy('id')
            ->get();
        $doc->sales_credit_notes = ProcurementResource::collection($creditNotes);

        return new ProcurementResource($doc);
    }

    public function aging(Request $request)
    {
        $today = today();
        $invoices = DB::table('sales_invoices')
            ->where('business_unit_id', $request->attributes->get('businessUnit')->id)
            ->whereRaw('(total_amount - COALESCE(credit_note_amount, 0) - paid_amount) > 0')
            ->orderBy('due_date')
            ->get();
        $buckets = array_fill_keys(['current', 'days_1_30', 'days_31_60', 'over_60'], '0.00');
        foreach ($invoices as $invoice) {
            $days = (int) $today->diffInDays($invoice->due_date, false);
            $bucket = match (true) {
                $days >= 0 => 'current',$days >= -30 => 'days_1_30',$days >= -60 => 'days_31_60',default => 'over_60'
            };
            $balance = BigDecimal::of((string) $invoice->total_amount)
                ->minus((string) ($invoice->credit_note_amount ?? '0'))
                ->minus((string) $invoice->paid_amount);
            if ($balance->isPositive()) {
                $buckets[$bucket] = (string) $balance->plus($buckets[$bucket])->toScale(2);
            }
        }

        return response()->json(['as_of' => $today->toDateString(), 'data' => $buckets]);
    }
}
