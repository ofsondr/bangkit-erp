<?php

namespace App\Http\Requests;

use App\Services\IndonesianVat;
use App\Services\ItemClassification;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SalesRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return $user->hasFullAccess() || $user->role === 'ADMIN_UNIT' ||
            ($user->role === 'FINANCE_HOLDING' && in_array($this->route()->getName(), ['invoice', 'receipt']));
    }

    public function rules(): array
    {
        $date = ['required', 'date_format:Y-m-d'];
        $money = ['required', 'numeric', 'decimal:0,2', 'gt:0', 'max:9999999999999.99'];

        return match ($this->route()->getName()) {
            'customer' => [
                'code' => 'nullable|string|max:30',
                'name' => 'required|string|max:150',
                'npwp' => 'nullable|string|max:30',
                'is_pkp' => 'sometimes|boolean',
                'default_tax_code' => ['nullable', Rule::in(IndonesianVat::CODES)],
                'phone' => 'nullable|string|max:30',
                'address' => 'nullable|string|max:1000',
                'is_internal' => 'sometimes|boolean',
                'linked_business_unit_id' => 'nullable|integer|exists:business_units,id',
                'is_active' => 'sometimes|boolean',
            ],
            'customer-po-transition' => $this->route('action') === 'reject' ? ['reason' => 'required|string|max:255'] : [],
            'order', 'customer-po' => ($this->route()->getName() === 'customer-po' ? [
                'po_number' => 'required|string|max:80',
                'requested_delivery_date' => 'required|date_format:Y-m-d|after_or_equal:date',
                'attachment' => 'nullable|array:name,mime_type,size_bytes',
                'attachment.name' => 'required_with:attachment|string|max:255',
                'attachment.mime_type' => 'sometimes|string|max:100',
                'attachment.size_bytes' => 'sometimes|integer|min:0',
            ] : []) + ['date' => $date, 'customer_id' => 'required|integer', 'items' => 'required|array|min:1|max:200',
                'items.*' => 'array:item_id,qty,uom,unit_price,tax_code,tax_reason', 'items.*.tax_code' => ['nullable', Rule::in(IndonesianVat::CODES)],
                'items.*.tax_reason' => 'nullable|string|max:255',
                'items.*.item_id' => ['required', 'integer', Rule::exists('items', 'id')->where('is_active', true)->where('item_type', ItemClassification::SALES_GOODS)->where('is_sellable', true)],
                'items.*.qty' => 'required|numeric|decimal:0,2|gt:0|max:9999999999.99', 'items.*.uom' => 'required|string|max:20', 'items.*.unit_price' => $money],
            'ship' => [
                'site' => ['sometimes', 'required', 'regex:/^[A-Z0-9_-]{1,32}$/'],
                'warehouse' => ['sometimes', 'required', 'regex:/^[A-Z0-9_-]{1,32}$/'],
                'date' => $date,
                'items' => 'sometimes|list|min:1|max:200',
                'items.*' => 'array:sales_order_item_id,qty',
                'items.*.sales_order_item_id' => 'required|integer|distinct',
                'items.*.qty' => 'required|numeric|decimal:0,2|gt:0|max:9999999999.99',
            ],
            'sale-return' => [
                'date' => $date,
                'reason' => 'required|string|max:255',
                'items' => 'sometimes|list|min:1|max:200',
                'items.*' => 'array:shipment_item_id,sales_order_item_id,qty',
                'items.*.shipment_item_id' => 'required_without:items.*.sales_order_item_id|integer',
                'items.*.sales_order_item_id' => 'required_without:items.*.shipment_item_id|integer',
                'items.*.qty' => 'required|numeric|decimal:0,2|gt:0|max:9999999999.99',
            ],
            'invoice' => [
                'tax_overrides' => 'sometimes|list|min:1|max:200',
                'tax_overrides.*' => 'array:sales_order_item_id,tax_code,tax_reason',
                'tax_overrides.*.sales_order_item_id' => 'required|integer|distinct',
                'tax_overrides.*.tax_code' => ['required', Rule::in(IndonesianVat::CODES)],
                'tax_overrides.*.tax_reason' => 'required|string|max:255',
                'tax_invoice_date' => 'nullable|date_format:Y-m-d', 'tax_invoice_number' => 'nullable|string|max:60', 'date' => $date, 'due_date' => [...$date, 'after_or_equal:date']],
            'receipt' => ['date' => $date, 'amount' => $money],
            default => ['date' => $date],
        };
    }

    public function messages(): array
    {
        return [
            'items.*.item_id.exists' => 'Item harus aktif dan berklasifikasi Barang Jualan untuk SO atau PO pelanggan.',
        ];
    }
}
