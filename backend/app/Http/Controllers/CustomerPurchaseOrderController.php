<?php

namespace App\Http\Controllers;

use App\Http\Requests\SalesRequest;
use App\Http\Resources\ProcurementResource;
use App\Services\CustomerPurchaseOrders;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CustomerPurchaseOrderController extends Controller
{
    private function documents(Request $request)
    {
        return DB::table('customer_purchase_orders')->where('business_unit_id', $request->attributes->get('businessUnit')->id);
    }

    public function index(Request $request)
    {
        $query = $this->documents($request);

        if ($request->boolean('convertible')) {
            $query->whereIn('status', ['DITERIMA', 'VALIDASI']);
        } elseif ($status = $request->query('status')) {
            $statuses = array_values(array_filter(array_map('trim', explode(',', (string) $status))));
            if ($statuses !== []) {
                $query->whereIn('status', $statuses);
            }
        }

        return ProcurementResource::collection($query->orderByDesc('id')->paginate(50));
    }

    public function show(Request $request, int $id)
    {
        return new ProcurementResource($this->documents($request)->where('id', $id)->firstOrFail());
    }

    public function store(SalesRequest $request, CustomerPurchaseOrders $service)
    {
        $po = $service->receive($request->attributes->get('businessUnit'), $request->user()->id, $request->validated());

        return (new ProcurementResource($po))->response()->setStatusCode(201);
    }

    public function transition(SalesRequest $request, CustomerPurchaseOrders $service, int $id, string $action)
    {
        return new ProcurementResource($service->transition($request->attributes->get('businessUnit'), $request->user()->id, $id, $action, $request->validated('reason')));
    }
}
