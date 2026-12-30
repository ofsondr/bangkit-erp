<?php

namespace App\Http\Requests;

use App\Services\IndonesianVat;
use App\Services\ItemClassification;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class MasterDataRequest extends FormRequest
{
    public function rules(): array
    {
        $route = $this->route()->getName();

        return match ($route) {
            'admin.customers.store', 'admin.customers.update' => [
                'business_unit_id' => ['nullable', 'integer', 'exists:business_units,id'],
                'code' => ['nullable', 'string', 'max:30'],
                'name' => ['required', 'string', 'max:150'],
                'npwp' => ['nullable', 'string', 'max:30'],
                'is_pkp' => ['sometimes', 'boolean'],
                'default_tax_code' => ['nullable', Rule::in(IndonesianVat::CODES)],
                'phone' => ['nullable', 'string', 'max:30'],
                'address' => ['nullable', 'string', 'max:1000'],
                'is_internal' => ['sometimes', 'boolean'],
                'linked_business_unit_id' => ['nullable', 'integer', 'exists:business_units,id'],
                'is_active' => ['sometimes', 'boolean'],
            ],
            'admin.vendors.store' => [
                'code' => ['required', 'string', 'max:30', Rule::unique('vendors', 'code')],
                'name' => ['required', 'string', 'max:150'],
                'npwp' => ['nullable', 'string', 'max:30'],
                'is_pkp' => ['sometimes', 'boolean'],
                'default_tax_code' => ['nullable', Rule::in(IndonesianVat::CODES)],
                'address' => ['nullable', 'string', 'max:1000'],
                'phone' => ['nullable', 'string', 'max:30'],
                'bank_account' => ['nullable', 'string', 'max:500'],
                'is_internal' => ['sometimes', 'boolean'],
                'linked_business_unit_id' => ['nullable', 'integer', 'exists:business_units,id', Rule::unique('vendors', 'linked_business_unit_id')],
                'is_active' => ['sometimes', 'boolean'],
            ],
            'admin.vendors.update' => [
                'code' => ['required', 'string', 'max:30', Rule::unique('vendors', 'code')->ignore($this->route('vendor'))],
                'name' => ['required', 'string', 'max:150'],
                'npwp' => ['nullable', 'string', 'max:30'],
                'is_pkp' => ['sometimes', 'boolean'],
                'default_tax_code' => ['nullable', Rule::in(IndonesianVat::CODES)],
                'address' => ['nullable', 'string', 'max:1000'],
                'phone' => ['nullable', 'string', 'max:30'],
                'bank_account' => ['nullable', 'string', 'max:500'],
                'is_internal' => ['sometimes', 'boolean'],
                'linked_business_unit_id' => ['nullable', 'integer', 'exists:business_units,id', Rule::unique('vendors', 'linked_business_unit_id')->ignore($this->route('vendor'))],
                'is_active' => ['sometimes', 'boolean'],
            ],
            'admin.items.store' => [
                'sku' => ['required', 'string', 'max:50', Rule::unique('items', 'sku')],
                'name' => ['required', 'string', 'max:150'],
                'tax_code' => ['nullable', Rule::in(IndonesianVat::CODES)],
                'category' => ['required', Rule::in(['FEED', 'DOC', 'OVK', 'LIVE_BIRD', 'SBB_SBL', 'PACKAGING', 'LOGISTICS', 'OTHER'])],
                'item_type' => ['sometimes', 'required', Rule::in(ItemClassification::TYPES)],
                'is_purchasable' => ['sometimes', 'boolean'],
                'default_uom' => ['required', Rule::in(['Sak', 'Kg', 'Box', 'Ekor', 'Pcs', 'Trip'])],
                'is_active' => ['sometimes', 'boolean'],
            ],
            'admin.items.update' => [
                'sku' => ['required', 'string', 'max:50', Rule::unique('items', 'sku')->ignore($this->route('item'))],
                'name' => ['required', 'string', 'max:150'],
                'tax_code' => ['nullable', Rule::in(IndonesianVat::CODES)],
                'category' => ['required', Rule::in(['FEED', 'DOC', 'OVK', 'LIVE_BIRD', 'SBB_SBL', 'PACKAGING', 'LOGISTICS', 'OTHER'])],
                'item_type' => ['sometimes', 'required', Rule::in(ItemClassification::TYPES)],
                'is_purchasable' => ['sometimes', 'boolean'],
                'default_uom' => ['required', Rule::in(['Sak', 'Kg', 'Box', 'Ekor', 'Pcs', 'Trip'])],
                'is_active' => ['sometimes', 'boolean'],
            ],
            'admin.terms.store', 'admin.terms.update' => [
                'name' => ['required', 'string', 'max:50'],
                'days' => ['required', 'integer', 'min:0', 'max:365'],
                'description' => ['nullable', 'string', 'max:255'],
            ],
            'admin.units.update' => [
                'name' => ['required', 'string', 'max:150'],
                'npwp' => ['nullable', 'string', 'max:30'],
                'is_pkp' => ['sometimes', 'boolean'],
                'default_tax_code' => ['nullable', Rule::in(IndonesianVat::CODES)],
                'address' => ['nullable', 'string', 'max:1000'],
                'bank_name' => ['nullable', 'string', 'max:80'],
                'bank_account_no' => ['nullable', 'string', 'max:80'],
                'bank_account_name' => ['nullable', 'string', 'max:150'],
                'po_approval_steps' => ['required', 'integer', 'min:1', 'max:5'],
                'is_active' => ['sometimes', 'boolean'],
                'logo' => ['nullable', 'file', 'mimes:png,jpg,jpeg,webp', 'max:2048'],
            ],
            'admin.users.store' => [
                'name' => ['required', 'string', 'max:150'],
                'email' => ['required', 'email', 'max:150', Rule::unique('users', 'email')],
                'password' => ['required', 'string', 'min:8', 'max:255'],
                'role' => ['required', Rule::in(['OWNER', 'SUPERADMIN', 'ADMIN', 'FINANCE_HOLDING', 'ADMIN_UNIT', 'APPROVER'])],
                'business_unit_id' => ['nullable', 'integer', 'exists:business_units,id'],
                'is_internal' => ['sometimes', 'boolean'],
                'is_active' => ['sometimes', 'boolean'],
            ],
            'admin.users.update' => [
                'name' => ['required', 'string', 'max:150'],
                'email' => ['required', 'email', 'max:150', Rule::unique('users', 'email')->ignore($this->route('user'))],
                'password' => ['nullable', 'string', 'min:8', 'max:255'],
                'role' => ['required', Rule::in(['OWNER', 'SUPERADMIN', 'ADMIN', 'FINANCE_HOLDING', 'ADMIN_UNIT', 'APPROVER'])],
                'business_unit_id' => ['nullable', 'integer', 'exists:business_units,id'],
                'is_internal' => ['sometimes', 'boolean'],
                'is_active' => ['sometimes', 'boolean'],
            ],
        };
    }
}
