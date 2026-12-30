<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class IdempotencyKey
{
    private const MUTATING_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

    public function handle(Request $request, Closure $next): Response
    {
        if (! in_array($request->method(), self::MUTATING_METHODS, true)) {
            return $next($request);
        }

        if (! $request->headers->has('Idempotency-Key')) {
            return $next($request);
        }

        $key = trim((string) $request->header('Idempotency-Key', ''));
        if ($key === '' || strlen($key) > 100) {
            return response()->json([
                'message' => 'Header Idempotency-Key harus berisi 1 sampai 100 karakter.',
            ], 422);
        }

        $user = $request->user();
        if (! $user) {
            return $next($request);
        }

        $unitHeader = filter_var($request->header('X-Business-Unit-Id'), FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]);
        $scopeUnitId = $unitHeader !== false ? (int) $unitHeader : 0;
        $method = $request->method();
        $path = $request->path();
        $hash = $this->fingerprint($request);

        $lookup = [
            'scope_unit_id' => $scopeUnitId,
            'user_id' => $user->id,
            'method' => $method,
            'path' => $path,
            'key' => $key,
        ];

        $existing = DB::table('idempotency_keys')->where($lookup)->first();
        if ($existing) {
            return $this->replayOrConflict($existing, $hash);
        }

        $response = $next($request);

        if ($response->getStatusCode() >= 200 && $response->getStatusCode() < 300) {
            $body = (string) $response->getContent();
            try {
                DB::table('idempotency_keys')->insert([
                    ...$lookup,
                    'request_hash' => $hash,
                    'status_code' => $response->getStatusCode(),
                    'response_body' => $body,
                    'created_at' => now(),
                ]);
            } catch (UniqueConstraintViolationException) {
                $raced = DB::table('idempotency_keys')->where($lookup)->first();
                if ($raced) {
                    return $this->replayOrConflict($raced, $hash);
                }
            }
        }

        return $response;
    }

    private function replayOrConflict(object $existing, string $hash): Response
    {
        if (! hash_equals((string) $existing->request_hash, $hash)) {
            return response()->json([
                'message' => 'Kunci idempotensi sudah digunakan untuk permintaan yang berbeda.',
            ], 409);
        }

        return response((string) $existing->response_body, (int) $existing->status_code, [
            'Content-Type' => 'application/json',
            'X-Idempotent-Replay' => 'true',
        ]);
    }

    private function fingerprint(Request $request): string
    {
        $payload = $request->except(['_token']);
        $normalized = $this->sortRecursive($payload);

        return hash('sha256', json_encode($normalized, JSON_THROW_ON_ERROR));
    }

    private function sortRecursive(mixed $value): mixed
    {
        if (! is_array($value)) {
            return is_object($value) ? (string) get_class($value) : $value;
        }
        if (array_is_list($value)) {
            return array_map(fn ($item) => $this->sortRecursive($item), $value);
        }
        ksort($value);
        foreach ($value as $k => $v) {
            $value[$k] = $this->sortRecursive($v);
        }

        return $value;
    }
}
