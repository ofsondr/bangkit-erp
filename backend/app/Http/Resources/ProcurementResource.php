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

        if (isset($data['po_number'], $data['requested_delivery_date'])) {
            foreach (['items', 'attachment'] as $field) {
                if (isset($data[$field])) {
                    $data[$field] = json_decode($data[$field], true, flags: JSON_THROW_ON_ERROR);
                }
            }
        }

        if (isset($data['tax_lines'])) {
            $data['tax_lines'] = json_decode($data['tax_lines'], true, flags: JSON_THROW_ON_ERROR);
        }

        if (array_key_exists('input_tax_creditable', $data)) {
            $data['input_tax_creditable'] = (bool) $data['input_tax_creditable'];
        }

        foreach (['dpp', 'subtotal', 'tax_amount', 'total_amount', 'paid_amount', 'amount', 'qty', 'qty_received', 'unit_price', 'balance'] as $field) {
            if (isset($data[$field])) {
                $data[$field] = (string) $data[$field];
            }
        }

        return $data;
    }
}
