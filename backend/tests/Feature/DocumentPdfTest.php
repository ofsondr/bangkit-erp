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
    }
}
