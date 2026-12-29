<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $userId = $request->user()->id;

        $items = DB::table('erp_notifications')
            ->where('user_id', $userId)
            ->orderByDesc('id')
            ->limit(25)
            ->get();

        $unread = DB::table('erp_notifications')
            ->where('user_id', $userId)
            ->whereNull('read_at')
            ->count();

        return response()->json([
            'data' => $items,
            'unread_count' => $unread,
        ]);
    }

    public function markRead(Request $request, int $notification): JsonResponse
    {
        DB::table('erp_notifications')
            ->where('id', $notification)
            ->where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json(['ok' => true]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        DB::table('erp_notifications')
            ->where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json(['ok' => true]);
    }
}
