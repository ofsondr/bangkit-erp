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
