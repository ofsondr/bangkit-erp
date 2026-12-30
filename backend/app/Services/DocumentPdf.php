<?php

namespace App\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Spatie\Browsershot\Browsershot;
use Spatie\LaravelPdf\Facades\Pdf;
use Spatie\LaravelPdf\PdfBuilder;

class DocumentPdf
{
    public function render(object $unit, string $kind, int $id): PdfBuilder
    {
        [$table, $title, $view] = match ($kind) {
            'purchase-orders' => ['purchase_orders', 'Purchase Order', 'purchase-order'],
            'sales-orders' => ['sales_orders', 'Sales Order', 'sales-order'],
            'invoices' => ['vendor_invoices', 'Ringkasan Invoice Vendor', 'invoice'],
            'sales-invoices' => ['sales_invoices', 'Invoice Penjualan', 'invoice'],
            'sales-credit-notes' => ['sales_credit_notes', 'Credit Note Penjualan', 'invoice'],
        };
        $doc = DB::table($table)->where('business_unit_id', $unit->id)->find($id);
        abort_unless($doc, 404);
        $number = $doc->po_number ?? $doc->invoice_number ?? $doc->number;
        $date = $doc->order_date ?? $doc->invoice_date ?? $doc->date ?? null;
        if ($kind === 'purchase-orders') {
            $signers = DB::table('users')->whereIn('id', [$doc->created_by, $doc->approved_by])->pluck('name', 'id');
            $doc->creator_name = $signers->get($doc->created_by);
            $doc->approver_name = $signers->get($doc->approved_by);
            $doc->notes = trim(preg_replace('/\[RICH-[^\]\r\n]+\]/', '', $doc->notes ?? ''));
        }
        $party = null;
        $lines = [];
        $reference = null;
        if (isset($doc->vendor_id)) {
            $vendor = DB::table('vendors')->find($doc->vendor_id);
            $party = $vendor?->name;
        }
        $order = $doc;
        if ($kind === 'sales-invoices') {
            $order = DB::table('shipments as s')->join('sales_orders as o', 'o.id', '=', 's.sales_order_id')
                ->where('s.business_unit_id', $unit->id)->where('o.business_unit_id', $unit->id)
                ->where('s.id', $doc->shipment_id)->select('o.*')->first();
            $reference = $order?->number;
        } elseif ($kind === 'sales-credit-notes') {
            $inv = DB::table('sales_invoices')->where('business_unit_id', $unit->id)->find($doc->sales_invoice_id);
            $reference = $inv?->number;
            if ($inv) {
                $order = DB::table('shipments as s')->join('sales_orders as o', 'o.id', '=', 's.sales_order_id')
                    ->where('s.business_unit_id', $unit->id)->where('o.business_unit_id', $unit->id)
                    ->where('s.id', $inv->shipment_id)->select('o.*')->first();
            }
        } elseif ($kind === 'invoices') {
            $reference = DB::table('purchase_orders')->where('business_unit_id', $unit->id)
                ->where('id', $doc->purchase_order_id)->value('po_number');
        }
        if (isset($order->customer_id)) {
            $party = DB::table('customers')->where('id', $order->customer_id)->value('name');
        }
        if ($view !== 'invoice') {
            $purchase = $kind === 'purchase-orders';
            $lines = DB::table(($purchase ? 'purchase_order_items' : 'sales_order_items').' as l')
                ->leftJoin('items as i', 'i.id', '=', 'l.item_id')
                ->where($purchase ? 'purchase_order_id' : 'sales_order_id', $id)
                ->orderBy('l.id')->get(['l.*', 'i.name as item_name']);
        } else {
            $lines = json_decode($doc->tax_lines ?? '[]') ?? [];
            $names = DB::table('items')->whereIn('id', array_column($lines, 'item_id'))->pluck('name', 'id');
            foreach ($lines as $line) {
                $line->item_name = $names[$line->item_id] ?? 'Item #'.$line->item_id;
            }
        }
        $formatDate = fn ($value) => $value ? Carbon::parse($value)->locale('id')->translatedFormat('j M Y') : '-';
        $money = fn ($value) => $value === null ? '-' : 'Rp'."\u{00A0}".number_format($value, 0, ',', '.');
        $vendorInvoice = $kind === 'invoices';
        $issuer = match ($kind) {
            'invoices', 'purchase-orders' => $unit,
            default => (object) ['name' => $unit->name],
        };
        $logoDataUri = $vendorInvoice ? null : $this->resolveLogoDataUri($unit);
        if ($view === 'invoice') {
            if ($kind === 'sales-credit-notes') {
                $details = ['Pelanggan' => $party, 'Invoice AR' => $reference, 'Tanggal' => $formatDate($date)];
                $totals = [
                    'Subtotal Retur' => $doc->subtotal,
                    'PPN' => $doc->tax_amount ?? '0.00',
                    'Total Credit Note' => $doc->total_amount,
                ];
                $notes = $doc->reason ? 'Alasan retur: '.$doc->reason : null;
            } else {
                $details = $vendorInvoice
                    ? ['Vendor' => $party, 'PO' => $reference]
                    : ['Pelanggan' => $party, 'SO' => $reference];
                $details += ['Tanggal' => $formatDate($date), 'Jatuh tempo' => $formatDate($doc->due_date)];
                $creditNoteAmt = $vendorInvoice ? '0.00' : (string) ($doc->credit_note_amount ?? '0.00');
                $netTotal = bcsub((string) $doc->total_amount, $creditNoteAmt, 2);
                $totals = ['Total invoice' => $doc->total_amount];
                if (! $vendorInvoice && bccomp($creditNoteAmt, '0.00', 2) > 0) {
                    $totals['Credit Note'] = bcsub('0.00', $creditNoteAmt, 2);
                }
                $totals['Dibayar'] = $doc->paid_amount;
                $totals['Sisa'] = bcsub($netTotal, (string) $doc->paid_amount, 2);
                $notes = $doc->tax_invoice_number ? 'Nomor faktur pajak: '.$doc->tax_invoice_number : null;
            }
        } else {
            $details = ['Tanggal' => $formatDate($date), ($purchase ? 'Vendor' : 'Pelanggan') => $party,
                'Status' => $purchase ? $doc->status : $this->salesStatus($unit->id, $id)];
            $totals = ['Subtotal' => $doc->subtotal ?? bcsub($doc->total_amount, $doc->tax_amount ?? 0, 2),
                'Pajak' => $doc->tax_amount, 'Total' => $doc->total_amount];
            $notes = $purchase ? $doc->notes : null;
        }

        return Pdf::view('pdf.'.$view, compact('doc', 'unit', 'title', 'number', 'lines', 'issuer', 'details', 'totals', 'money', 'notes', 'logoDataUri'))
            ->withBrowsershot(static fn (Browsershot $browser) => self::configureBrowsershot($browser))
            ->format('a4')->name(Str::slug($number).'.pdf');
    }

    public static function configureBrowsershot(Browsershot $browser): void
    {
        $tempPath = config('laravel-pdf.browsershot.temp_path') ?: storage_path('framework/cache/pdf');
        if (! is_dir($tempPath)) {
            @mkdir($tempPath, 0775, true);
        }
        $browser->setCustomTempPath($tempPath);
        $browser->timeout(60);

        if (! config('laravel-pdf.browsershot.node_modules_path') && is_dir(base_path('node_modules'))) {
            $browser->setNodeModulePath(base_path('node_modules'));
        }

        $configuredChrome = config('laravel-pdf.browsershot.chrome_path') ?: (getenv('LARAVEL_PDF_CHROME_PATH') ?: getenv('PUPPETEER_EXECUTABLE_PATH') ?: null);
        if ($configuredChrome) {
            $browser->setChromePath($configuredChrome);
        } elseif (PHP_OS_FAMILY === 'Linux') {
            if (! config('laravel-pdf.browsershot.node_binary') && is_executable('/usr/local/bin/node')) {
                $browser->setNodeBinary('/usr/local/bin/node');
            }

            foreach (['/usr/bin/chromium-headless-shell', '/usr/bin/chromium', '/usr/bin/google-chrome'] as $candidate) {
                if (is_executable($candidate)) {
                    $browser->setChromePath($candidate);
                    break;
                }
            }
        } elseif (PHP_OS_FAMILY === 'Windows') {
            foreach ([
                'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
                'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
                'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
                'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
            ] as $candidate) {
                if (is_file($candidate)) {
                    $browser->setChromePath($candidate);
                    break;
                }
            }
        }

        if (config('laravel-pdf.browsershot.no_sandbox') || (PHP_OS_FAMILY === 'Linux' && file_exists('/.dockerenv'))) {
            $browser->noSandbox()
                ->addChromiumArguments([
                    'disable-setuid-sandbox',
                    'disable-dev-shm-usage',
                ]);
        }
    }

    private function salesStatus(int $unitId, int $orderId): string
    {
        $shipments = DB::table('shipments')->where('business_unit_id', $unitId)->where('sales_order_id', $orderId)->pluck('id');
        if ($shipments->isEmpty()) {
            return 'OPEN';
        }
        $invoices = DB::table('sales_invoices')->where('business_unit_id', $unitId)->whereIn('shipment_id', $shipments)->get();
        if ($invoices->isEmpty()) {
            $shippedQty = (string) DB::table('shipment_items')->whereIn('shipment_id', $shipments)->sum('qty');
            $returnedQty = (string) DB::table('sales_return_items as ri')
                ->join('sales_returns as r', 'r.id', '=', 'ri.sales_return_id')
                ->whereIn('r.shipment_id', $shipments)
                ->sum('qty');
            if (bccomp($shippedQty, '0', 2) > 0 && bccomp($returnedQty, $shippedQty, 2) >= 0) {
                return 'RETURNED';
            }

            return 'DELIVERED';
        }

        $totalNet = '0.00';
        $totalPaid = '0.00';
        foreach ($invoices as $inv) {
            $net = bcsub((string) $inv->total_amount, (string) ($inv->credit_note_amount ?? '0'), 2);
            $totalNet = bcadd($totalNet, $net, 2);
            $totalPaid = bcadd($totalPaid, (string) $inv->paid_amount, 2);
        }

        return match (true) {
            bccomp($totalNet, '0.00', 2) <= 0 => 'RETURNED',
            bccomp($totalPaid, '0.00', 2) <= 0 => 'INVOICED',
            bccomp($totalPaid, $totalNet, 2) >= 0 => 'PAID',
            default => 'PARTIAL',
        };
    }

    private function resolveLogoDataUri(object $unit): ?string
    {
        if (! empty($unit->logo_path) && Storage::disk('local')->exists($unit->logo_path)) {
            $bytes = Storage::disk('local')->get($unit->logo_path);
            $mime = Storage::disk('local')->mimeType($unit->logo_path) ?: 'image/png';

            return 'data:'.$mime.';base64,'.base64_encode($bytes);
        }

        foreach ([
            ['assets/bangkit-erp-placeholder-logo.svg', 'image/svg+xml'],
            ['assets/bangkit-erp-placeholder-logo.png', 'image/png'],
        ] as [$relativePath, $mime]) {
            $fallbackPath = resource_path($relativePath);
            if (is_file($fallbackPath)) {
                $bytes = file_get_contents($fallbackPath);
                if ($bytes !== false) {
                    return 'data:'.$mime.';base64,'.base64_encode($bytes);
                }
            }
        }

        return null;
    }
}
