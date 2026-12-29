<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ActiveUser
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        abort_unless($user?->is_active && ($user->hasHoldingAccess()
            || ($user->business_unit_id && in_array($user->role, ['ADMIN_UNIT', 'APPROVER'], true))), 403);

        return $next($request);
    }
}
