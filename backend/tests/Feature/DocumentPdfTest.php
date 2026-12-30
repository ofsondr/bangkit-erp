<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\DocumentPdf;
use Database\Seeders\RichDemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Spatie\Browsershot\Browsershot;
use Spatie\LaravelPdf\Facades\Pdf;
use Tests\TestCase;

class DocumentPdfTest extends TestCase
{
    use RefreshDatabase;

    public function test_configure_browsershot_applies_temp_path_and_container_flags_when_no_sandbox_enabled(): void
    {
        config()->set('laravel-pdf.browsershot.no_sandbox', true);
        config()->set('laravel-pdf.browsershot.temp_path', null);

        $browser = Browsershot::html('<p>Invoice</p>');
        DocumentPdf::configureBrowsershot($browser);

        $command = $browser->createPdfCommand();
        $args = $command['options']['args'] ?? [];

        $this->assertContains('--no-sandbox', $args);
        $this->assertContains('--disable-setuid-sandbox', $args);
        $this->assertContains('--disable-dev-shm-usage', $args);
    }

    public function test_sales_invoice_pdf_endpoint_renders_downloadable_invoice(): void
    {
        $this->seed(RichDemoSeeder::class);
        Pdf::fake();

        $owner = User::where('role', 'OWNER')->firstOrFail();
        $invoice = DB::table('sales_invoices')->orderBy('id')->first();
        $this->assertNotNull($invoice);

        $this->get("/api/v1/sales-invoices/{$invoice->id}/pdf")->assertUnauthorized();

        $response = $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $invoice->business_unit_id)
            ->get("/api/v1/sales-invoices/{$invoice->id}/pdf");

        $response->assertOk();

        Pdf::assertRespondedWithPdf(function ($pdf) use ($invoice) {
            return $pdf->viewName === 'pdf.invoice'
                && $pdf->isDownload()
                && str_contains($pdf->downloadName, '.pdf')
                && ($pdf->viewData['number'] ?? null) === $invoice->number;
        });
    }

    public function test_real_invoice_with_one_hundred_lines_spans_multiple_pages(): void
    {
        if (! getenv('RUN_REAL_PDF_TEST')) {
            $this->markTestSkipped('Enable RUN_REAL_PDF_TEST with the Chromium PDF runtime installed.');
        }
        $this->seed(RichDemoSeeder::class);
        $invoice = DB::table('sales_invoices')->firstOrFail();
        $parts = [];
        for ($row = 1; $row <= 100; $row++) {
            $parts[] = ['item_id' => 900000 + $row, 'tax_code' => 'EXEMPT', 'tax_amount' => '0.00', 'dpp' => '100.00'];
        }
        DB::table('sales_invoices')->where('id', $invoice->id)->update([
            'tax_lines' => json_encode($parts, JSON_THROW_ON_ERROR), 'total_amount' => '10000.00', 'paid_amount' => '0.00',
        ]);
        $unit = DB::table('business_units')->find($invoice->business_unit_id);
        $bytes = base64_decode(app(DocumentPdf::class)->render($unit, 'sales-invoices', $invoice->id)->base64(), true);
        $this->assertStringStartsWith('%PDF-', $bytes);
        $this->assertGreaterThan(1, preg_match_all('~/Type\s*/Page\b~', $bytes));
        $this->assertStringContainsString('%%EOF', $bytes);
        if ($output = getenv('REAL_PDF_TEST_OUTPUT')) {
            file_put_contents($output, $bytes);
        }
    }

    public function test_real_concurrent_pdf_renders_succeed_without_collisions(): void
    {
        if (! getenv('RUN_REAL_PDF_TEST')) {
            $this->markTestSkipped('Enable RUN_REAL_PDF_TEST with the Chromium PDF runtime installed.');
        }

        $this->seed(RichDemoSeeder::class);
        $invoice = DB::table('sales_invoices')->firstOrFail();
        $po = DB::table('purchase_orders')->firstOrFail();
        $so = DB::table('sales_orders')->firstOrFail();

        $invUnit = DB::table('business_units')->find($invoice->business_unit_id);
        $poUnit = DB::table('business_units')->find($po->business_unit_id);
        $soUnit = DB::table('business_units')->find($so->business_unit_id);

        $htmlPayloads = [
            'invoice' => view('pdf.invoice', [
                'doc' => $invoice,
                'unit' => $invUnit,
                'title' => 'Invoice Penjualan',
                'number' => $invoice->number,
                'lines' => array_map(fn (int $i) => (object) ['item_name' => "Item #{$i}", 'tax_code' => 'EXEMPT', 'dpp' => '100.00', 'tax_amount' => '0.00'], range(1, 60)),
                'issuer' => (object) ['name' => $invUnit->name],
                'details' => ['Tanggal' => $invoice->date],
                'totals' => ['Total invoice' => $invoice->total_amount],
                'money' => fn ($v) => 'Rp '.number_format((float) $v, 0, ',', '.'),
                'notes' => null,
                'logoDataUri' => null,
            ])->render(),
            'po' => view('pdf.purchase-order', [
                'doc' => $po,
                'unit' => $poUnit,
                'title' => 'Purchase Order',
                'number' => $po->po_number,
                'lines' => array_map(fn (int $i) => (object) ['item_name' => "Pakan #{$i}", 'qty' => '10', 'uom' => 'Sak', 'unit_price' => '100000', 'subtotal' => '1000000'], range(1, 50)),
                'issuer' => $poUnit,
                'details' => ['Tanggal' => $po->order_date],
                'totals' => ['Total' => $po->total_amount],
                'money' => fn ($v) => 'Rp '.number_format((float) $v, 0, ',', '.'),
                'notes' => null,
                'logoDataUri' => null,
            ])->render(),
            'so' => view('pdf.sales-order', [
                'doc' => $so,
                'unit' => $soUnit,
                'title' => 'Sales Order',
                'number' => $so->number,
                'lines' => array_map(fn (int $i) => (object) ['item_name' => "Karkas #{$i}", 'qty' => '5', 'uom' => 'Kg', 'unit_price' => '35000', 'subtotal' => '175000'], range(1, 50)),
                'issuer' => (object) ['name' => $soUnit->name],
                'details' => ['Tanggal' => $so->date],
                'totals' => ['Total' => $so->total_amount],
                'money' => fn ($v) => 'Rp '.number_format((float) $v, 0, ',', '.'),
                'notes' => null,
                'logoDataUri' => null,
            ])->render(),
        ];

        $tmpDir = storage_path('framework/cache/pdf-concurrent-'.uniqid('', true));
        @mkdir($tmpDir, 0775, true);

        $procs = [];
        $outputs = [];
        $php = PHP_BINARY;
        $autoload = base_path('vendor/autoload.php');
        $appBase = base_path();

        try {
            foreach ($htmlPayloads as $name => $html) {
                $htmlPath = $tmpDir.DIRECTORY_SEPARATOR.$name.'.html';
                $pdfPath = $tmpDir.DIRECTORY_SEPARATOR.$name.'.pdf';
                file_put_contents($htmlPath, $html);
                $outputs[$name] = $pdfPath;

                $script = sprintf(
                    'require %s; $app = require %s; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); $b = Spatie\Browsershot\Browsershot::html(file_get_contents(%s))->format("A4"); App\Services\DocumentPdf::configureBrowsershot($b); $b->save(%s);',
                    var_export($autoload, true),
                    var_export($appBase.DIRECTORY_SEPARATOR.'bootstrap'.DIRECTORY_SEPARATOR.'app.php', true),
                    var_export($htmlPath, true),
                    var_export($pdfPath, true)
                );

                $spec = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
                $proc = proc_open([$php, '-r', $script], $spec, $pipes, $appBase);
                $this->assertIsResource($proc);
                fclose($pipes[0]);
                $procs[$name] = [$proc, $pipes[1], $pipes[2]];
            }

            foreach ($procs as $name => [$proc, $stdout, $stderr]) {
                $out = stream_get_contents($stdout);
                $err = stream_get_contents($stderr);
                fclose($stdout);
                fclose($stderr);
                $code = proc_close($proc);
                $this->assertSame(0, $code, "Concurrent PDF render [{$name}] failed: {$out} {$err}");
                $this->assertFileExists($outputs[$name]);
                $bytes = file_get_contents($outputs[$name]);
                $this->assertStringStartsWith('%PDF-', $bytes);
                $this->assertGreaterThan(1, preg_match_all('~/Type\s*/Page\b~', $bytes));
                $this->assertStringContainsString('%%EOF', $bytes);
            }
        } finally {
            foreach (glob($tmpDir.DIRECTORY_SEPARATOR.'*') ?: [] as $f) {
                @unlink($f);
            }
            @rmdir($tmpDir);
        }
    }

    public function test_sales_invoice_pdf_rejects_mismatched_business_unit(): void
    {
        $this->seed(RichDemoSeeder::class);
        Pdf::fake();

        $owner = User::where('role', 'OWNER')->firstOrFail();
        $invoice = DB::table('sales_invoices')->orderBy('id')->first();
        $otherUnitId = DB::table('business_units')
            ->where('id', '!=', $invoice->business_unit_id)
            ->value('id');

        $this->actingAs($owner)
            ->withHeader('X-Business-Unit-Id', (string) $otherUnitId)
            ->get("/api/v1/sales-invoices/{$invoice->id}/pdf")
            ->assertNotFound();

        $order = DB::table('sales_orders')->where('business_unit_id', $invoice->business_unit_id)->firstOrFail();
        $this->get("/api/v1/sales-orders/{$order->id}/pdf")->assertNotFound();
        $this->withHeader('X-Business-Unit-Id', (string) $order->business_unit_id)
            ->get("/api/v1/sales-orders/{$order->id}/pdf")->assertOk();
    }
}
