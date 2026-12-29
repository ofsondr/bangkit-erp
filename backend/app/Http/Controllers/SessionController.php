<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SessionController extends Controller
{
    public function csrf(Request $request): JsonResponse
    {
        return response()->json(['csrf_token' => $request->session()->token()]);
    }

    public function store(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email', 'max:150'],
            'password' => ['required', 'string', 'max:255'],
        ]);

        if (! Auth::attempt([...$credentials, 'is_active' => true])) {
            throw ValidationException::withMessages(['email' => 'The email address or password is incorrect.']);
        }

        $request->session()->regenerate();

        return $this->show($request);
    }

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $units = DB::table('business_units')->where('is_active', true)
            ->when(! $user->hasHoldingAccess(), fn ($query) => $query->where('id', $user->business_unit_id))
            ->orderBy('code')->get(['id', 'code', 'name', 'type']);

        return response()->json([
            'user' => $user->only(['id', 'name', 'role', 'business_unit_id']),
            'business_units' => $units,
            'csrf_token' => $request->session()->token(),
        ]);
    }

    public function destroy(Request $request): JsonResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return $this->csrf($request);
    }
}
