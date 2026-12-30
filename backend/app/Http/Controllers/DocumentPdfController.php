<?php

namespace App\Http\Controllers;

use App\Services\DocumentPdf;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class DocumentPdfController extends Controller
{
    public function __invoke(Request $request, string $kind, int $id, DocumentPdf $pdf): Response
    {
        $document = $pdf->render($request->attributes->get('businessUnit'), $kind, $id)->download();

        try {
            return $document->toResponse($request);
        } catch (\Exception $exception) {
            report($exception);
            abort(503, 'Pembuatan PDF sementara tidak tersedia.');
        }
    }
}
