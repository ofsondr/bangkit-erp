<?php

namespace App\Http\Controllers;

use App\Http\Requests\MasterDataRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class MasterDataController extends Controller
{
    public function vendors(Request $request): JsonResponse
    {
        $this->authorizeMasterRead($request);
        $search = trim((string) $request->query('search', ''));

        $rows = DB::table('vendors')
            ->leftJoin('business_units', 'business_units.id', '=', 'vendors.linked_business_unit_id')
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($sub) use ($search): void {
                    $sub->whereLike('vendors.code', "%{$search}%")
                        ->orWhereLike('vendors.name', "%{$search}%");
                });
            })
            ->orderByDesc('vendors.is_internal')
            ->orderBy('vendors.name')
            ->get([
                'vendors.id',
                'vendors.code',
                'vendors.name',
                'vendors.npwp',
                'vendors.address',
                'vendors.phone',
                'vendors.bank_account',
                'vendors.is_internal',
                'vendors.linked_business_unit_id',
                'business_units.code as linked_unit_code',
                'vendors.is_active',
            ]);

        return response()->json(['data' => $rows]);
    }

    public function storeVendor(MasterDataRequest $request): JsonResponse
    {
        $this->authorizeMasterWrite($request);
        $data = $request->validated();
        $now = now();
        $id = DB::table('vendors')->insertGetId([
            'code' => strtoupper(trim($data['code'])),
            'name' => trim($data['name']),
            'npwp' => $data['npwp'] ?? null,
            'address' => $data['address'] ?? null,
            'phone' => $data['phone'] ?? null,
            'bank_account' => $data['bank_account'] ?? null,
            'is_internal' => false,
            'linked_business_unit_id' => null,
            'is_active' => $data['is_active'] ?? true,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['data' => ['id' => $id]], 201);
    }

    public function updateVendor(MasterDataRequest $request, int $vendor): JsonResponse
    {
        $this->authorizeMasterWrite($request);
        $existing = DB::table('vendors')->find($vendor);
        abort_unless($existing, 404);

        if ($existing->is_internal && ! $request->user()->hasFullAccess()) {
            abort(403, 'Internal group vendors can only be edited by Holding administrators.');
        }

        $data = $request->validated();
        $updates = [
            'name' => trim($data['name']),
            'npwp' => $data['npwp'] ?? null,
            'address' => $data['address'] ?? null,
            'phone' => $data['phone'] ?? null,
            'bank_account' => $data['bank_account'] ?? null,
            'updated_at' => now(),
        ];

        if (! $existing->is_internal) {
            $updates['code'] = strtoupper(trim($data['code']));
            if (array_key_exists('is_active', $data)) {
                $updates['is_active'] = (bool) $data['is_active'];
            }
        }

        DB::table('vendors')->where('id', $vendor)->update($updates);

        return response()->json(['data' => ['id' => $vendor]]);
    }

    public function items(Request $request): JsonResponse
    {
        $this->authorizeMasterRead($request);
        $search = trim((string) $request->query('search', ''));

        $rows = DB::table('items')
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($sub) use ($search): void {
                    $sub->whereLike('sku', "%{$search}%")
                        ->orWhereLike('name', "%{$search}%");
                });
            })
            ->orderBy('name')
            ->get(['id', 'sku', 'name', 'category', 'tax_code', 'default_uom', 'is_active']);

        return response()->json(['data' => $rows]);
    }

    public function storeItem(MasterDataRequest $request): JsonResponse
    {
        $this->authorizeMasterWrite($request);
        $data = $request->validated();
        $now = now();
        $id = DB::table('items')->insertGetId([
            'sku' => strtoupper(trim($data['sku'])),
            'name' => trim($data['name']),
            'category' => $data['category'],
            'tax_code' => $data['tax_code'] ?? null,
            'default_uom' => $data['default_uom'],
            'is_active' => $data['is_active'] ?? true,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['data' => ['id' => $id]], 201);
    }

    public function updateItem(MasterDataRequest $request, int $item): JsonResponse
    {
        $this->authorizeMasterWrite($request);
        abort_unless(DB::table('items')->where('id', $item)->exists(), 404);
        $data = $request->validated();

        DB::table('items')->where('id', $item)->update([
            'sku' => strtoupper(trim($data['sku'])),
            'name' => trim($data['name']),
            'category' => $data['category'],
            'tax_code' => $data['tax_code'] ?? null,
            'default_uom' => $data['default_uom'],
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
            'updated_at' => now(),
        ]);

        return response()->json(['data' => ['id' => $item]]);
    }

    public function paymentTerms(Request $request): JsonResponse
    {
        $this->authorizeMasterRead($request);

        return response()->json([
            'data' => DB::table('payment_terms')->orderBy('days')->orderBy('name')->get(['id', 'name', 'days', 'description']),
        ]);
    }

    public function storePaymentTerm(MasterDataRequest $request): JsonResponse
    {
        abort_unless($request->user()->hasHoldingAccess(), 403);
        $data = $request->validated();
        $now = now();
        $id = DB::table('payment_terms')->insertGetId([
            'name' => trim($data['name']),
            'days' => (int) $data['days'],
            'description' => $data['description'] ?? null,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['data' => ['id' => $id]], 201);
    }

    public function updatePaymentTerm(MasterDataRequest $request, int $term): JsonResponse
    {
        abort_unless($request->user()->hasHoldingAccess(), 403);
        abort_unless(DB::table('payment_terms')->where('id', $term)->exists(), 404);
        $data = $request->validated();

        DB::table('payment_terms')->where('id', $term)->update([
            'name' => trim($data['name']),
            'days' => (int) $data['days'],
            'description' => $data['description'] ?? null,
            'updated_at' => now(),
        ]);

        return response()->json(['data' => ['id' => $term]]);
    }

    public function businessUnits(Request $request): JsonResponse
    {
        abort_unless($request->user()->hasHoldingAccess(), 403);

        $rows = DB::table('business_units')
            ->orderBy('code')
            ->get([
                'id',
                'code',
                'name',
                'type',
                'npwp',
                'address',
                'logo_path',
                'bank_info',
                'po_number_format',
                'seq_reset_period',
                'po_approval_steps',
                'is_active',
            ])
            ->map(function (object $unit): object {
                $unit->bank_info = $unit->bank_info ? json_decode($unit->bank_info, true) : null;
                $unit->logo_url = $unit->logo_path ? "/api/v1/business-units/{$unit->id}/logo" : null;
                unset($unit->logo_path);

                return $unit;
            });

        return response()->json(['data' => $rows]);
    }

    public function updateBusinessUnit(MasterDataRequest $request, int $businessUnit): JsonResponse
    {
        abort_unless($request->user()->hasFullAccess(), 403);
        $existing = DB::table('business_units')->find($businessUnit);
        abort_unless($existing, 404);

        $data = $request->validated();
        $bankInfo = null;
        if (! empty($data['bank_name']) || ! empty($data['bank_account_no']) || ! empty($data['bank_account_name'])) {
            $bankInfo = json_encode([
                'bank' => $data['bank_name'] ?? '',
                'account_no' => $data['bank_account_no'] ?? '',
                'account_name' => $data['bank_account_name'] ?? '',
            ], JSON_THROW_ON_ERROR);
        }

        $logoPath = $existing->logo_path;
        if ($request->hasFile('logo')) {
            $stored = $request->file('logo')->store('unit-logos', 'local');
            abort_if($stored === false, 500, 'Could not save logo.');
            if ($existing->logo_path && Storage::disk('local')->exists($existing->logo_path)) {
                Storage::disk('local')->delete($existing->logo_path);
            }
            $logoPath = $stored;
        }

        DB::table('business_units')->where('id', $businessUnit)->update([
            'name' => trim($data['name']),
            'npwp' => $data['npwp'] ?? null,
            'address' => $data['address'] ?? null,
            'bank_info' => $bankInfo,
            'logo_path' => $logoPath,
            'po_approval_steps' => (int) $data['po_approval_steps'],
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : (bool) $existing->is_active,
            'updated_at' => now(),
        ]);

        DB::table('vendors')
            ->where('is_internal', true)
            ->where('linked_business_unit_id', $businessUnit)
            ->update([
                'name' => trim($data['name']),
                'npwp' => $data['npwp'] ?? null,
                'address' => $data['address'] ?? null,
                'updated_at' => now(),
            ]);

        return response()->json(['data' => ['id' => $businessUnit]]);
    }

    public function unitLogo(Request $request, int $businessUnit)
    {
        $path = DB::table('business_units')->where('id', $businessUnit)->value('logo_path');
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path);
    }

    public function users(Request $request): JsonResponse
    {
        abort_unless($request->user()->hasFullAccess(), 403);

        $rows = DB::table('users')
            ->leftJoin('business_units', 'business_units.id', '=', 'users.business_unit_id')
            ->orderBy('users.name')
            ->get([
                'users.id',
                'users.name',
                'users.email',
                'users.role',
                'users.business_unit_id',
                'business_units.code as business_unit_code',
                'business_units.name as business_unit_name',
                'users.is_active',
                'users.created_at',
            ]);

        return response()->json(['data' => $rows]);
    }

    public function storeUser(MasterDataRequest $request): JsonResponse
    {
        abort_unless($request->user()->hasFullAccess(), 403);
        $data = $request->validated();
        $unitId = $this->resolveUserUnit($data['role'], $data['business_unit_id'] ?? null);

        $user = new User([
            'name' => trim($data['name']),
            'email' => strtolower(trim($data['email'])),
            'password' => $data['password'],
        ]);
        $user->forceFill([
            'role' => $data['role'],
            'business_unit_id' => $unitId,
            'is_active' => $data['is_active'] ?? true,
        ])->save();

        return response()->json(['data' => ['id' => $user->id]], 201);
    }

    public function updateUser(MasterDataRequest $request, int $user): JsonResponse
    {
        abort_unless($request->user()->hasFullAccess(), 403);
        $target = User::query()->find($user);
        abort_unless($target, 404);

        $data = $request->validated();
        $nextActive = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : (bool) $target->is_active;
        $nextRole = $data['role'];

        if ((int) $target->id === (int) $request->user()->id) {
            if (! $nextActive) {
                throw ValidationException::withMessages(['is_active' => 'You cannot deactivate your own account.']);
            }
            if (! in_array($nextRole, ['OWNER', 'SUPERADMIN', 'ADMIN'], true)) {
                throw ValidationException::withMessages(['role' => 'You cannot remove your own administrative access.']);
            }
        }

        $unitId = $this->resolveUserUnit($nextRole, $data['business_unit_id'] ?? null);

        $target->name = trim($data['name']);
        $target->email = strtolower(trim($data['email']));
        $target->forceFill([
            'role' => $nextRole,
            'business_unit_id' => $unitId,
            'is_active' => $nextActive,
        ]);

        if (! empty($data['password'])) {
            $target->password = Hash::make($data['password']);
            $target->remember_token = null;
        }

        $target->save();

        return response()->json(['data' => ['id' => $target->id]]);
    }

    private function resolveUserUnit(string $role, ?int $unitId): ?int
    {
        $unitScoped = in_array($role, ['ADMIN_UNIT', 'APPROVER'], true);
        if ($unitScoped && ! $unitId) {
            throw ValidationException::withMessages(['business_unit_id' => 'Select a business unit for unit-scoped roles.']);
        }

        return $unitScoped ? $unitId : null;
    }

    private function authorizeMasterRead(Request $request): void
    {
        $user = $request->user();
        abort_unless($user->hasHoldingAccess() || $user->role === 'ADMIN_UNIT', 403);
    }

    private function authorizeMasterWrite(Request $request): void
    {
        $user = $request->user();
        abort_unless($user->hasHoldingAccess() || $user->role === 'ADMIN_UNIT', 403);
    }
}
