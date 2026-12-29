<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Arr;

class ProcurementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $data = Arr::except((array) $this->resource, [
            'attachment_path', 'proof_path', 'raw_payload', 'bank_info', 'bank_account',
        ]);

        foreach (['subtotal', 'tax_amount', 'total_amount', 'paid_amount', 'amount', 'qty', 'qty_received', 'unit_price', 'balance'] as $field) {
            if (isset($data[$field])) {
                $data[$field] = (string) $data[$field];
            }
        }

        return $data;
    }
}
