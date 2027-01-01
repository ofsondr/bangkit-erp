<?php

namespace App\Http\Requests;

use App\Services\IndonesianVat;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProcurementRequest extends FormRequest
{
    public function authorize(): bool
    {
        $roles = match ($this->route()->getName()) {
            'orders.transition', 'requests.transition' => in_array($this->input('action'), ['approve', 'reject'], true)
                ? ['APPROVER'] : ['ADMIN_UNIT'],
            'invoices.store', 'payments.store' => ['FINANCE_HOLDING', 'ADMIN_UNIT'],
            'orders.store', 'orders.update', 'requests.store', 'receipts.store' => ['ADMIN_UNIT'],
            default => [],
        };

        return $this->user()->hasFullAccess() || in_array($this->user()->role, $roles, true);
    }

    public function rules(): array
    {
        $money = ['regex:/^\d{1,13}(?:\.\d{1,2})?$/', 'numeric'];
        $quantity = ['regex:/^\d{1,10}(?:\.\d{1,2})?$/', 'numeric', 'min:0.01'];
        $uom = Rule::in(['Sak', 'Kg', 'Box', 'Ekor', 'Pcs', 'Trip']);
        $orderRules = [
            'vendor_id' => ['required', 'integer'],
            'payment_term_id' => ['required', 'integer'],
            'order_date' => ['required', 'date_format:Y-m-d'],
            'expected_delivery_date' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:order_date'],
            'legacy_po_ref' => ['nullable', 'string', 'max:60'],
            'tax_amount' => ['sometimes', 'required', ...$money],
            'notes' => ['nullable', 'string', 'max:4000'],
            'items' => ['required', 'list', 'min:1', 'max:100'],
            'items.*' => ['required', 'array:item_id,qty,uom,unit_price,tax_code,tax_reason,description'],
            'items.*.tax_code' => ['nullable', Rule::in(IndonesianVat::CODES)],
            'items.*.tax_reason' => 'nullable|string|max:255',
            'items.*.item_id' => ['required', 'integer', Rule::exists('items', 'id')->where('is_active', true)->where('is_purchasable', true)],
            'items.*.qty' => ['required', ...$quantity],
            'items.*.uom' => ['required', $uom],
            'items.*.unit_price' => ['required', ...$money],
            'items.*.description' => ['nullable', 'string', 'max:255'],
        ];

        return match ($this->route()->getName()) {
            'orders.store' => [
                ...$orderRules,
                'purchase_request_id' => ['nullable', 'integer'],
            ],
            'orders.update' => [
                ...$orderRules,
                'resubmit' => ['sometimes', 'boolean'],
            ],
            'orders.transition' => [
                'action' => ['required', Rule::in(['submit', 'approve', 'reject', 'cancel'])],
                'reason' => ['required_if:action,reject', 'nullable', 'string', 'max:1000'],
            ],
            'requests.transition' => [
                'action' => ['required', Rule::in(['submit', 'approve', 'reject', 'cancel'])],
            ],
            'requests.store' => [
                'request_date' => ['required', 'date_format:Y-m-d'],
                'notes' => ['nullable', 'string', 'max:4000'],
                'items' => ['required', 'list', 'min:1', 'max:100'],
                'items.*' => ['required', 'array:item_id,qty,uom,notes'],
                'items.*.item_id' => ['required', 'integer', Rule::exists('items', 'id')->where('is_active', true)->where('is_purchasable', true)],
                'items.*.qty' => ['required', ...$quantity],
                'items.*.uom' => ['required', $uom],
                'items.*.notes' => ['nullable', 'string', 'max:255'],
            ],
            'receipts.store' => [
                'site' => ['sometimes', 'required', 'regex:/^[A-Z0-9_-]{1,32}$/'], 'warehouse' => ['sometimes', 'required', 'regex:/^[A-Z0-9_-]{1,32}$/'],
                'received_date' => ['required', 'date_format:Y-m-d'],
                'vendor_delivery_note_no' => ['nullable', 'string', 'max:100'],
                'notes' => ['nullable', 'string', 'max:4000'],
                'items' => ['required', 'list', 'min:1', 'max:100'],
                'items.*' => ['required', 'array:purchase_order_item_id,qty_received'],
                'items.*.purchase_order_item_id' => ['required', 'integer', 'distinct'],
                'items.*.qty_received' => ['required', ...$quantity],
            ],
            'invoices.store' => [
                'allocations' => 'sometimes|list|min:1|max:100',
                'allocations.*' => 'array:purchase_order_item_id,gross,tax_code,tax_reason,subtotal',
                'allocations.*.purchase_order_item_id' => 'required|integer|distinct',
                'allocations.*.tax_code' => ['sometimes', Rule::in(IndonesianVat::CODES)],
                'allocations.*.tax_reason' => 'required_with:allocations.*.tax_code|string|max:255',
                'allocations.*.subtotal' => ['required_with:allocations.*.tax_code', ...$money],
                'allocations.*.gross' => ['required', 'min:0.01', ...$money],
                'input_tax_creditable' => 'sometimes|boolean',
                'tax_invoice_date' => 'nullable|date_format:Y-m-d', 'tax_invoice_number' => 'nullable|string|max:60', 'invoice_number' => ['required', 'string', 'max:100'],
                'invoice_date' => ['required', 'date_format:Y-m-d'],
                'total_amount' => ['required', 'min:0.01', ...$money],
                'attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            ],
            'payments.store' => [
                'payment_date' => ['required', 'date_format:Y-m-d'],
                'amount' => ['required', 'min:0.01', ...$money],
                'payment_method' => ['required', Rule::in(['TRANSFER', 'CASH', 'GIRO'])],
                'reference_no' => ['nullable', 'string', 'max:100'],
                'is_advance' => ['sometimes', 'boolean'],
                'proof' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            ],
        };
    }

    public function messages(): array
    {
        return [
            'items.*.item_id.exists' => 'Item harus aktif dan tersedia untuk pembelian (PO/PR vendor).',
        ];
    }
}
