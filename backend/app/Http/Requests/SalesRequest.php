<?php

namespace App\Http\Requests;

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
            'customer' => ['name' => 'required|string|max:150'],
            'order' => ['date' => $date, 'customer_id' => 'required|integer', 'items' => 'required|array|min:1|max:200',
                'items.*' => 'array:item_id,qty,uom,unit_price', 'items.*.item_id' => ['required', 'integer', Rule::exists('items', 'id')->where('is_active', true)],
                'items.*.qty' => 'required|numeric|decimal:0,2|gt:0|max:9999999999.99', 'items.*.uom' => 'required|string|max:20', 'items.*.unit_price' => $money],
            'ship' => ['site' => ['sometimes', 'required', 'regex:/^[A-Z0-9_-]{1,32}$/'], 'warehouse' => ['sometimes', 'required', 'regex:/^[A-Z0-9_-]{1,32}$/'], 'date' => $date],
            'sale-return' => ['date' => $date, 'reason' => 'required|string|max:255'],
            'invoice' => ['date' => $date, 'due_date' => [...$date, 'after_or_equal:date']],
            'receipt' => ['date' => $date, 'amount' => $money],
            default => ['date' => $date],
        };
    }
}
