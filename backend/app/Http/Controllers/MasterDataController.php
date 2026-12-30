<?php

namespace App\Http\Controllers;

use App\Http\Requests\MasterDataRequest;
use App\Models\User;
use App\Services\ItemClassification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class MasterDataController extends Controller
{
    public function customers(Request $request): JsonResponse
    {
        $this->authorizeMasterRead($request);
        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $unitFilter = $request->query('business_unit_id');

        $rows = DB::table('customers')
            ->join('business_units as owner_unit', 'owner_unit.id', '=', 'customers.business_unit_id')
            ->leftJoin('business_units as linked_unit', 'linked_unit.id', '=', 'customers.linked_business_unit_id')
            ->when(! $user->hasHoldingAccess(), fn ($query) => $query->where('customers.business_unit_id', $user->business_unit_id))
            ->when($user->hasHoldingAccess() && is_numeric($unitFilter), fn ($query) => $query->where('customers.business_unit_id', (int) $unitFilter))
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($sub) use ($search): void {
                    $sub->whereLike('customers.code', "%{$search}%")
                        ->orWhereLike('customers.name', "%{$search}%")
                        ->orWhereLike('customers.npwp', "%{$search}%");
                });
            })
            ->orderByDesc('customers.is_internal')
            ->orderBy('customers.name')
            ->get([
                'customers.id',
                'customers.business_unit_id',
                'owner_unit.code as business_unit_code',
                'owner_unit.name as business_unit_name',
                'customers.code',
                'customers.name',
                'customers.npwp',
                'customers.is_pkp',
                'customers.default_tax_code',
                'customers.phone',
                'customers.address',
                'customers.is_internal',
                'customers.linked_business_unit_id',
                'linked_unit.code as linked_unit_code',
                'linked_unit.name as linked_unit_name',
                'customers.is_active',
                'customers.created_at',
            ])
            ->map(function (object $row): object {
                $row->is_pkp = (bool) $row->is_pkp;
                $row->is_internal = (bool) ($row->is_internal || $row->linked_business_unit_id !== null);
                $row->is_active = (bool) $row->is_active;

                return $row;
            });

        return response()->json(['data' => $rows]);
    }

    public function storeCustomer(MasterDataRequest $request): JsonResponse
    {
        $this->authorizeMasterWrite($request);
        $user = $request->user();
        $data = $request->validated();

        $unitId = $user->hasHoldingAccess()
            ? (isset($data['business_unit_id']) ? (int) $data['business_unit_id'] : null)
            : (int) $user->business_unit_id;

        if (! $unitId) {
            throw ValidationException::withMessages(['business_unit_id' => 'Pilih unit bisnis pemilik pelanggan.']);
        }

        $isInternal = (bool) ($data['is_internal'] ?? false);
        if ($isInternal && ! $user->hasFullAccess()) {
            abort(403, 'Pelanggan internal antar-PT hanya dapat dibuat oleh administrator Holding.');
        }

        $linkedUnitId = $isInternal && ! empty($data['linked_business_unit_id'])
            ? (int) $data['linked_business_unit_id']
            : null;
        $code = $this->normalizeCode($data['code'] ?? null);

        $this->validateCustomerConstraints($unitId, $code, $linkedUnitId);

        $now = now();
        $id = DB::table('customers')->insertGetId([
            'business_unit_id' => $unitId,
            'code' => $code,
            'name' => trim($data['name']),
            'npwp' => $this->nullableTrim($data['npwp'] ?? null),
            'is_pkp' => (bool) ($data['is_pkp'] ?? false),
            'default_tax_code' => $data['default_tax_code'] ?? null,
            'phone' => $this->nullableTrim($data['phone'] ?? null),
            'address' => $this->nullableTrim($data['address'] ?? null),
            'is_internal' => $isInternal,
            'linked_business_unit_id' => $linkedUnitId,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return response()->json(['data' => ['id' => $id]], 201);
    }

    public function updateCustomer(MasterDataRequest $request, int $customer): JsonResponse
    {
        $this->authorizeMasterWrite($request);
        $user = $request->user();
        $existing = DB::table('customers')->find($customer);
        abort_unless($existing, 404);

        if (! $user->hasHoldingAccess() && (int) $existing->business_unit_id !== (int) $user->business_unit_id) {
            abort(403, 'Anda hanya dapat mengubah pelanggan pada unit bisnis Anda.');
        }

        $data = $request->validated();
        $existingInternal = (bool) ($existing->is_internal || $existing->linked_business_unit_id !== null);
        $requestedInternal = array_key_exists('is_internal', $data) ? (bool) $data['is_internal'] : $existingInternal;

        if (($existingInternal || $requestedInternal) && ! $user->hasFullAccess()) {
            abort(403, 'Pelanggan internal antar-PT hanya dapat diubah oleh administrator Holding.');
        }

        $unitId = $user->hasHoldingAccess() && ! empty($data['business_unit_id'])
            ? (int) $data['business_unit_id']
            : (int) $existing->business_unit_id;

        $isInternal = $user->hasFullAccess() ? $requestedInternal : $existingInternal;
        $linkedUnitId = $isInternal
            ? (array_key_exists('linked_business_unit_id', $data)
                ? ($data['linked_business_unit_id'] ? (int) $data['linked_business_unit_id'] : null)
                : ($existing->linked_business_unit_id ? (int) $existing->linked_business_unit_id : null))
            : null;
        $code = array_key_exists('code', $data)
            ? $this->normalizeCode($data['code'])
            : $existing->code;

        $this->validateCustomerConstraints($unitId, $code, $linkedUnitId, $customer);

        DB::table('customers')->where('id', $customer)->update([
            'business_unit_id' => $unitId,
            'code' => $code,
            'name' => trim($data['name']),
            'npwp' => $this->nullableTrim($data['npwp'] ?? null),
            'is_pkp' => array_key_exists('is_pkp', $data) ? (bool) $data['is_pkp'] : (bool) $existing->is_pkp,
            'default_tax_code' => $data['default_tax_code'] ?? null,
            'phone' => $this->nullableTrim($data['phone'] ?? null),
            'address' => $this->nullableTrim($data['address'] ?? null),
            'is_internal' => $isInternal,
            'linked_business_unit_id' => $linkedUnitId,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : (bool) $existing->is_active,
            'updated_at' => now(),
        ]);

        return response()->json(['data' => ['id' => $customer]]);
    }

    public function vendors(Request $request): JsonResponse
    {
        $this->authorizeMasterRead($request);
        $search = trim((string) $request->query('search', ''));

        $rows = DB::table('vendors')
            ->leftJoin('business_units', 'business_units.id', '=', 'vendors.linked_business_unit_id')
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($sub) use ($search): void {
                    $sub->whereLike('vendors.code', "%{$search}%")
                        ->orWhereLike('vendors.name', "%{$search}%")
                        ->orWhereLike('vendors.npwp', "%{$search}%");
                });
            })
            ->orderByDesc('vendors.is_internal')
            ->orderBy('vendors.name')
            ->get([
                'vendors.id',
                'vendors.code',
                'vendors.name',
                'vendors.npwp',
                'vendors.is_pkp',
                'vendors.default_tax_code',
                'vendors.address',
                'vendors.phone',
                'vendors.bank_account',
                'vendors.is_internal',
                'vendors.linked_business_unit_id',
                'business_units.code as linked_unit_code',
                'business_units.name as linked_unit_name',
                'vendors.is_active',
            ])
            ->map(function (object $row): object {
                $row->is_pkp = (bool) $row->is_pkp;
                $row->is_internal = (bool) $row->is_internal;
                $row->is_active = (bool) $row->is_active;

                return $row;
            });

        return response()->json(['data' => $rows]);
    }

    public function storeVendor(MasterDataRequest $request): JsonResponse
    {
        $this->authorizeMasterWrite($request);
        $data = $request->validated();
        $isInternal = (bool) ($data['is_internal'] ?? false);

        if ($isInternal && ! $request->user()->hasFullAccess()) {
            abort(403, 'Internal group vendors can only be created by Holding administrators.');
        }

        $linkedUnitId = $isInternal && ! empty($data['linked_business_unit_id'])
            ? (int) $data['linked_business_unit_id']
            : null;

        $now = now();
        $id = DB::table('vendors')->insertGetId([
            'code' => strtoupper(trim($data['code'])),
            'name' => trim($data['name']),
            'npwp' => $this->nullableTrim($data['npwp'] ?? null),
            'is_pkp' => (bool) ($data['is_pkp'] ?? false),
            'default_tax_code' => $data['default_tax_code'] ?? null,
            'address' => $this->nullableTrim($data['address'] ?? null),
            'phone' => $this->nullableTrim($data['phone'] ?? null),
            'bank_account' => $this->nullableTrim($data['bank_account'] ?? null),
            'is_internal' => $isInternal,
            'linked_business_unit_id' => $linkedUnitId,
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

        $data = $request->validated();
        $requestedInternal = array_key_exists('is_internal', $data)
            ? (bool) $data['is_internal']
            : (bool) $existing->is_internal;

        if (((bool) $existing->is_internal || $requestedInternal) && ! $request->user()->hasFullAccess()) {
            abort(403, 'Internal group vendors can only be edited by Holding administrators.');
        }

        $updates = [
            'name' => trim($data['name']),
            'npwp' => $this->nullableTrim($data['npwp'] ?? null),
            'is_pkp' => array_key_exists('is_pkp', $data) ? (bool) $data['is_pkp'] : (bool) $existing->is_pkp,
            'default_tax_code' => $data['default_tax_code'] ?? null,
            'address' => $this->nullableTrim($data['address'] ?? null),
            'phone' => $this->nullableTrim($data['phone'] ?? null),
            'bank_account' => $this->nullableTrim($data['bank_account'] ?? null),
            'updated_at' => now(),
        ];

        if (! $existing->is_internal) {
            $updates['code'] = strtoupper(trim($data['code']));
            if (array_key_exists('is_active', $data)) {
                $updates['is_active'] = (bool) $data['is_active'];
            }
        }

        if ($request->user()->hasFullAccess()) {
            $updates['is_internal'] = $requestedInternal;
            $updates['linked_business_unit_id'] = $requestedInternal
                ? (array_key_exists('linked_business_unit_id', $data)
                    ? ($data['linked_business_unit_id'] ? (int) $data['linked_business_unit_id'] : null)
                    : ($existing->linked_business_unit_id ? (int) $existing->linked_business_unit_id : null))
                : null;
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
        $itemType = trim((string) $request->query('item_type', ''));
        $category = trim((string) $request->query('category', ''));

        $rows = DB::table('items')
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($sub) use ($search): void {
                    $sub->whereLike('sku', "%{$search}%")
                        ->orWhereLike('name', "%{$search}%");
                });
            })
            ->when(in_array($itemType, ItemClassification::TYPES, true), fn ($query) => $query->where('item_type', $itemType))
            ->when($category !== '', fn ($query) => $query->where('category', $category))
            ->orderBy('name')
            ->get(['id', 'sku', 'name', 'category', 'item_type', 'is_sellable', 'is_purchasable', 'tax_code', 'default_uom', 'is_active'])
            ->map(function (object $row): object {
                $row->is_sellable = (bool) $row->is_sellable;
                $row->is_purchasable = (bool) $row->is_purchasable;
                $row->is_active = (bool) $row->is_active;

                return $row;
            });

        return response()->json(['data' => $rows]);
    }

    public function storeItem(MasterDataRequest $request): JsonResponse
    {
        $this->authorizeMasterWrite($request);
        $data = $request->validated();
        $classification = ItemClassification::resolve(
            $data['item_type'] ?? null,
            $data['category'],
            array_key_exists('is_purchasable', $data) ? (bool) $data['is_purchasable'] : null,
        );
        $now = now();
        $id = DB::table('items')->insertGetId([
            'sku' => strtoupper(trim($data['sku'])),
            'name' => trim($data['name']),
            'category' => $data['category'],
            'item_type' => $classification['item_type'],
            'is_sellable' => $classification['is_sellable'],
            'is_purchasable' => $classification['is_purchasable'],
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
        $existing = DB::table('items')->find($item);
        abort_unless($existing, 404);
        $data = $request->validated();
        $classification = ItemClassification::resolve(
            $data['item_type'] ?? $existing->item_type,
            $data['category'],
            array_key_exists('is_purchasable', $data) ? (bool) $data['is_purchasable'] : (bool) $existing->is_purchasable,
        );

        DB::table('items')->where('id', $item)->update([
            'sku' => strtoupper(trim($data['sku'])),
            'name' => trim($data['name']),
            'category' => $data['category'],
            'item_type' => $classification['item_type'],
            'is_sellable' => $classification['is_sellable'],
            'is_purchasable' => $classification['is_purchasable'],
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
                'is_pkp',
                'default_tax_code',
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
                $unit->is_pkp = (bool) $unit->is_pkp;
                $unit->is_active = (bool) $unit->is_active;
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

        $isPkp = array_key_exists('is_pkp', $data) ? (bool) $data['is_pkp'] : (bool) $existing->is_pkp;
        $defaultTaxCode = array_key_exists('default_tax_code', $data)
            ? ($data['default_tax_code'] ?: null)
            : $existing->default_tax_code;

        DB::table('business_units')->where('id', $businessUnit)->update([
            'name' => trim($data['name']),
            'npwp' => $this->nullableTrim($data['npwp'] ?? null),
            'is_pkp' => $isPkp,
            'default_tax_code' => $defaultTaxCode,
            'address' => $this->nullableTrim($data['address'] ?? null),
            'bank_info' => $bankInfo,
            'logo_path' => $logoPath,
            'po_approval_steps' => (int) $data['po_approval_steps'],
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : (bool) $existing->is_active,
            'updated_at' => now(),
        ]);

        $syncPayload = [
            'name' => trim($data['name']),
            'npwp' => $this->nullableTrim($data['npwp'] ?? null),
            'is_pkp' => $isPkp,
            'default_tax_code' => $defaultTaxCode,
            'address' => $this->nullableTrim($data['address'] ?? null),
            'updated_at' => now(),
        ];

        DB::table('vendors')
            ->where('is_internal', true)
            ->where('linked_business_unit_id', $businessUnit)
            ->update($syncPayload);

        DB::table('customers')
            ->where('is_internal', true)
            ->where('linked_business_unit_id', $businessUnit)
            ->update($syncPayload);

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
                'users.is_internal',
                'users.business_unit_id',
                'business_units.code as business_unit_code',
                'business_units.name as business_unit_name',
                'users.is_active',
                'users.created_at',
            ])
            ->map(function (object $row): object {
                $row->is_internal = (bool) $row->is_internal;
                $row->is_active = (bool) $row->is_active;

                return $row;
            });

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
            'is_internal' => array_key_exists('is_internal', $data) ? (bool) $data['is_internal'] : true,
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
        $nextInternal = array_key_exists('is_internal', $data) ? (bool) $data['is_internal'] : (bool) $target->is_internal;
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
            'is_internal' => $nextInternal,
            'is_active' => $nextActive,
        ]);

        if (! empty($data['password'])) {
            $target->password = Hash::make($data['password']);
            $target->remember_token = null;
        }

        $target->save();

        return response()->json(['data' => ['id' => $target->id]]);
    }

    private function validateCustomerConstraints(int $unitId, ?string $code, ?int $linkedUnitId, ?int $ignoreId = null): void
    {
        if ($linkedUnitId !== null) {
            if ($linkedUnitId === $unitId) {
                throw ValidationException::withMessages([
                    'linked_business_unit_id' => 'PT terkait tidak boleh sama dengan unit bisnis pemilik pelanggan.',
                ]);
            }

            $duplicateLink = DB::table('customers')
                ->where('business_unit_id', $unitId)
                ->where('linked_business_unit_id', $linkedUnitId)
                ->when($ignoreId !== null, fn ($query) => $query->where('id', '!=', $ignoreId))
                ->exists();

            if ($duplicateLink) {
                throw ValidationException::withMessages([
                    'linked_business_unit_id' => 'Pelanggan internal untuk PT terkait ini sudah terdaftar pada unit bisnis tersebut.',
                ]);
            }
        }

        if ($code !== null) {
            $duplicateCode = DB::table('customers')
                ->where('business_unit_id', $unitId)
                ->where('code', $code)
                ->when($ignoreId !== null, fn ($query) => $query->where('id', '!=', $ignoreId))
                ->exists();

            if ($duplicateCode) {
                throw ValidationException::withMessages([
                    'code' => 'Kode pelanggan sudah digunakan pada unit bisnis ini.',
                ]);
            }
        }
    }

    private function normalizeCode(?string $code): ?string
    {
        $trimmed = trim((string) $code);

        return $trimmed === '' ? null : strtoupper($trimmed);
    }

    private function nullableTrim(?string $value): ?string
    {
        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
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
