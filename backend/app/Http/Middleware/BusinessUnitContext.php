<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class BusinessUnitContext
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $id = filter_var($request->header('X-Business-Unit-Id'), FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]);

        if ($request->routeIs('document-pdf') && $request->route('kind') === 'sales-orders'
            && $user->hasHoldingAccess()) {
            $id = DB::table('sales_orders')->where('id', $request->route('id'))->value('business_unit_id');
            abort_if($id === null, 404);
        }

        abort_if($id === false, 422, 'Select an active business unit.');
        abort_unless($user->hasHoldingAccess() || (int) $user->business_unit_id === $id, 403);

        $unit = DB::table('business_units')->where('is_active', true)->find($id);
        abort_unless($unit, 404);
        $request->attributes->set('businessUnit', $unit);

        return $next($request);
    }
}
