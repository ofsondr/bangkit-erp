<?php

namespace App\Http\Controllers;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InventoryController extends Controller
{
    public function balances(Request $request)
    {
        $keys = ['business_unit_id', 'site', 'warehouse', 'item_id', 'uom'];

        return DB::table('stock_movements')->where('business_unit_id', $request->attributes->get('businessUnit')->id)
            ->select($keys)->selectRaw('SUM(qty) AS balance')->groupBy(...$keys)->orderBy('site')->orderBy('warehouse')->orderBy('item_id')->orderBy('uom')->paginate(100);
    }

    public function movements(Request $request)
    {
        return DB::table('stock_movements')->where('business_unit_id', $request->attributes->get('businessUnit')->id)
            ->orderByDesc('movement_date')->orderBy('kind')->orderByDesc('line_id')->paginate(100);
    }

    public function transfer(Request $request)
    {
        $unit = $request->attributes->get('businessUnit')->id;
        abort_unless($request->user()->hasFullAccess() || $request->user()->role === 'ADMIN_UNIT', 403);
        $location = ['required', 'regex:/^[A-Z0-9_-]{1,32}$/'];
        $data = $request->validate([
            'reference' => ['required', 'uuid'], 'from_site' => $location, 'from_warehouse' => $location,
            'to_site' => $location, 'to_warehouse' => $location, 'destination_unit_id' => ['required', 'integer'],
            'item_id' => ['required', 'integer'], 'uom' => ['required', 'string', 'max:20'],
            'qty' => ['required', 'numeric', 'regex:/^\d{1,10}(?:\.\d{1,2})?$/', 'min:0.01'],
        ]);
        abort_if($unit != $data['destination_unit_id'] && ! $request->user()->hasFullAccess(), 403);
        abort_if($unit == $data['destination_unit_id'] && $data['from_site'] === $data['to_site'] && $data['from_warehouse'] === $data['to_warehouse'], 422, 'Choose a different destination.');

        return DB::transaction(function () use ($request, $data, $unit) {
            DB::table('business_units')->where('id', $unit)->lockForUpdate()->firstOrFail();
            $existing = DB::table('stock_transfers')->where('business_unit_id', $unit)->where('reference', $data['reference'])->first();
            if ($existing) {
                foreach ($data as $key => $value) {
                    abort_if($value != $existing->$key, 409, 'Reference already used for another transfer.');
                }

                return response()->json(['id' => $existing->id]);
            }
            abort_unless(DB::table('business_units')->where('is_active', true)->where('id', $data['destination_unit_id'])->exists(), 422);
            $available = DB::table('stock_movements')->where(['business_unit_id' => $unit, 'site' => $data['from_site'], 'warehouse' => $data['from_warehouse'], 'item_id' => $data['item_id'], 'uom' => $data['uom']])->sum('qty');
            abort_if($available < $data['qty'], 422, 'Insufficient stock.');
            $id = DB::table('stock_transfers')->insertGetId([...$data, 'business_unit_id' => $unit, 'date' => today()->toDateString(), 'created_by' => $request->user()->id]);

            return response()->json(['id' => $id], 201);
        }, 3);
    }

    public function closing(Request $request)
    {
        $data = $request->validate(['period' => ['required', 'date_format:Y-m']]);
        $start = CarbonImmutable::createFromFormat('!Y-m', $data['period']);
        $query = DB::table('closing_entries')->where('business_unit_id', $request->attributes->get('businessUnit')->id)
            ->whereBetween('entry_date', [$start->toDateString(), $start->endOfMonth()->toDateString()]);

        $vat = fn ($table, $date) => DB::table($table)
            ->where('business_unit_id', $request->attributes->get('businessUnit')->id)
            ->whereBetween(DB::raw("COALESCE(tax_invoice_date, $date)"), [$start->toDateString(), $start->endOfMonth()->toDateString()]);
        $sales = $vat('sales_invoices', 'date');
        $purchases = $vat('vendor_invoices', 'invoice_date');
        $output = self::decimalString((clone $sales)->sum('tax_amount'));
        $input = self::decimalString((clone $purchases)->where('input_tax_creditable', true)->sum('tax_amount'));
        $inputTotal = self::decimalString((clone $purchases)->sum('tax_amount'));

        $totals = (clone $query)
            ->select('kind', 'debit', 'credit')
            ->selectRaw('SUM(amount) AS amount')
            ->groupBy('kind', 'debit', 'credit')
            ->get()
            ->map(function (object $row): object {
                $row->amount = self::decimalString($row->amount);

                return $row;
            });

        return [
            'vat' => [
                'output' => $output,
                'input_creditable' => $input,
                'input_total' => $inputTotal,
                'net' => bcsub($output, $input, 2),
                'unclassified_invoices' => $sales->whereNull('tax_amount')->count() + $purchases->whereNull('tax_amount')->count(),
            ],
            'period' => $data['period'],
            'totals' => $totals,
            'entries' => $query->orderBy('entry_date')->orderBy('kind')->orderBy('document_id')->paginate(100)->withQueryString(),
        ];
    }

    private static function decimalString(mixed $value): string
    {
        if ($value === null || $value === '') {
            return '0.00';
        }
        if (is_int($value) || is_float($value)) {
            return sprintf('%.2f', $value);
        }
        $trimmed = trim((string) $value);
        if ($trimmed === '') {
            return '0.00';
        }
        if (stripos($trimmed, 'e') !== false) {
            return sprintf('%.2f', (float) $trimmed);
        }

        return bcadd($trimmed, '0', 2);
    }
}
