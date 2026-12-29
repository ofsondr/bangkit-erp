<?php

namespace Database\Seeders;

use App\Models\User;
use App\Services\Procurement;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class DemoTransactionsSeeder extends Seeder
{
    public function run(Procurement $procurement): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('Demo transactions can only be seeded in a local or test database.');
        }

        $owner = User::query()->where('email', 'owner@bangkit.example')->where('role', 'OWNER')->firstOrFail();
        $today = CarbonImmutable::today(config('app.timezone'));

        DB::transaction(function () use ($procurement, $owner, $today): void {
            $now = now();
            $units = DB::table('business_units')
                ->whereIn('code', ['BSSP', 'GSS', 'MMM', 'BMU'])
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('code');
            if ($units->count() !== 4) {
                throw new RuntimeException('Run DemoSeeder to create the four Bangkit Corp business units first.');
            }

            $vendors = DB::table('vendors')
                ->whereIn('code', ['EXT-PAKAN', 'EXT-DOC', 'EXT-OVK', 'EXT-PACK', 'EXT-COLD', 'INT-BSSP', 'INT-GSS', 'INT-MMM'])
                ->pluck('id', 'code');
            $items = DB::table('items')
                ->whereIn('sku', ['FEED-BR1', 'FEED-BR2', 'DOC-FS', 'OVK-NDIB', 'LIVE-BIRD', 'SBB', 'SBL', 'PACK-VAC', 'LOG-COLD'])
                ->pluck('id', 'sku');
            $terms = DB::table('payment_terms')->pluck('id', 'name');
            $termDays = DB::table('payment_terms')->pluck('days', 'name');

            $scenarios = [
                [
                    'ref' => 'BSSP-FEED-01',
                    'unit' => 'BSSP',
                    'vendor' => 'EXT-PAKAN',
                    'term' => 'Net 30',
                    'due_in' => -8,
                    'state' => 'PARTIAL',
                    'legacy_ref' => 'MAC-BSSP-26-0811',
                    'notes' => 'Pengiriman pakan fase starter & finisher untuk Kandang Cileungsi Blok A.',
                    'tax' => '0.00',
                    'with_pr' => true,
                    'lines' => [
                        ['FEED-BR1', '300', 'Sak', '415000'],
                        ['FEED-BR2', '200', 'Sak', '405000'],
                    ],
                ],
                [
                    'ref' => 'BSSP-DOC-02',
                    'unit' => 'BSSP',
                    'vendor' => 'EXT-DOC',
                    'term' => 'Net 14',
                    'due_in' => 4,
                    'state' => 'OPEN',
                    'legacy_ref' => null,
                    'notes' => 'Chick-in siklus Desember Kandang 3, wajib sertifikat kesehatan DOC.',
                    'tax' => '0.00',
                    'with_pr' => false,
                    'lines' => [
                        ['DOC-FS', '120', 'Box', '680000'],
                    ],
                ],
                [
                    'ref' => 'GSS-PACK-03',
                    'unit' => 'GSS',
                    'vendor' => 'EXT-PACK',
                    'term' => 'Net 30',
                    'due_in' => 11,
                    'state' => 'RECEIPT_PARTIAL',
                    'legacy_ref' => null,
                    'notes' => 'Pengadaan plastik vacuum ukuran 1 kg dan karton master cold storage.',
                    'tax' => '2112000.00',
                    'with_pr' => false,
                    'lines' => [
                        ['PACK-VAC', '400', 'Box', '48000'],
                    ],
                ],
                [
                    'ref' => 'MMM-COLD-04',
                    'unit' => 'MMM',
                    'vendor' => 'EXT-COLD',
                    'term' => 'Net 30',
                    'due_in' => 21,
                    'state' => 'OPEN',
                    'legacy_ref' => null,
                    'notes' => 'Armada truk pendingin suhu -18C untuk pengiriman karkas ke hub distribusi.',
                    'tax' => '0.00',
                    'with_pr' => false,
                    'lines' => [
                        ['LOG-COLD', '18', 'Trip', '1850000'],
                    ],
                ],
                [
                    'ref' => 'BSSP-OVK-05',
                    'unit' => 'BSSP',
                    'vendor' => 'EXT-OVK',
                    'term' => 'Net 14',
                    'due_in' => -14,
                    'state' => 'PAID',
                    'legacy_ref' => 'MAC-BSSP-26-0794',
                    'notes' => 'Stok vaksin ND-IB dan suplemen elektrolit kandang.',
                    'tax' => '1732500.00',
                    'with_pr' => false,
                    'lines' => [
                        ['OVK-NDIB', '350', 'Pcs', '45000'],
                    ],
                ],
                [
                    'ref' => 'BMU-INT-GSS-06',
                    'unit' => 'BMU',
                    'vendor' => 'INT-GSS',
                    'term' => 'Net 14',
                    'due_in' => 5,
                    'state' => 'PARTIAL',
                    'legacy_ref' => null,
                    'notes' => 'PO Intercompany suplai karkas SBB dan SBL untuk kontrak HORECA Jabodetabek.',
                    'tax' => '0.00',
                    'with_pr' => false,
                    'lines' => [
                        ['SBB', '2000', 'Kg', '33500'],
                        ['SBL', '1500', 'Kg', '37000'],
                    ],
                ],
                [
                    'ref' => 'BMU-INT-BSSP-07',
                    'unit' => 'BMU',
                    'vendor' => 'INT-BSSP',
                    'term' => 'Net 7',
                    'due_in' => -3,
                    'state' => 'OPEN',
                    'legacy_ref' => null,
                    'notes' => 'PO Intercompany panen Live Bird ukuran 1.4-1.6 kg untuk pasar induk.',
                    'tax' => '0.00',
                    'with_pr' => false,
                    'lines' => [
                        ['LIVE-BIRD', '1400', 'Ekor', '24500'],
                    ],
                ],
                [
                    'ref' => 'BMU-INT-MMM-08',
                    'unit' => 'BMU',
                    'vendor' => 'INT-MMM',
                    'term' => 'Net 14',
                    'due_in' => 16,
                    'state' => 'APPROVED_ONLY',
                    'legacy_ref' => null,
                    'notes' => 'PO Intercompany persiapan stok SBL potongan supermarket minggu depan.',
                    'tax' => '0.00',
                    'with_pr' => false,
                    'lines' => [
                        ['SBL', '1200', 'Kg', '36800'],
                    ],
                ],
                [
                    'ref' => 'GSS-OVK-09',
                    'unit' => 'GSS',
                    'vendor' => 'EXT-PACK',
                    'term' => 'Net 30',
                    'due_in' => 24,
                    'state' => 'PENDING',
                    'legacy_ref' => null,
                    'notes' => 'Menunggu persetujuan Manager RPA untuk penambahan stok karton ekspor.',
                    'tax' => '0.00',
                    'with_pr' => false,
                    'lines' => [
                        ['PACK-VAC', '250', 'Box', '48000'],
                    ],
                ],
            ];

            foreach ($scenarios as $scenario) {
                $unit = $units[$scenario['unit']];
                $tag = '['.$scenario['ref'].'] '.$scenario['notes'];
                if (DB::table('purchase_orders')->where('business_unit_id', $unit->id)->where('notes', $tag)->exists()) {
                    continue;
                }

                $emailPrefix = strtolower($scenario['unit']);
                $admin = User::query()
                    ->where('email', $emailPrefix.'@bangkit.example')
                    ->where('business_unit_id', $unit->id)
                    ->where('role', 'ADMIN_UNIT')
                    ->firstOrFail();
                $approver = User::query()
                    ->where('email', 'approver.'.$emailPrefix.'@bangkit.example')
                    ->where('business_unit_id', $unit->id)
                    ->where('role', 'APPROVER')
                    ->firstOrFail();

                $days = (int) $termDays[$scenario['term']];
                $invoiceDate = $today->addDays($scenario['due_in'] - $days);
                $orderDate = $invoiceDate->subDays(2);
                $orderItems = array_map(fn (array $line): array => [
                    'item_id' => $items[$line[0]],
                    'qty' => $line[1],
                    'uom' => $line[2],
                    'unit_price' => $line[3],
                ], $scenario['lines']);

                $requestId = null;
                if ($scenario['with_pr']) {
                    $requestId = $procurement->createRequest($unit, $admin, [
                        'request_date' => $orderDate->subDay()->toDateString(),
                        'notes' => 'Permintaan pakan broiler rutin dari Kepala Kandang Blok A.',
                        'items' => array_map(fn (array $line): array => array_diff_key($line, ['unit_price' => true]), $orderItems),
                    ]);
                    $procurement->transitionRequest($unit, $requestId, 'submit');
                    $procurement->transitionRequest($unit, $requestId, 'approve');
                }

                $order = $procurement->createOrder($unit, $admin, [
                    'vendor_id' => $vendors[$scenario['vendor']],
                    'payment_term_id' => $terms[$scenario['term']],
                    'purchase_request_id' => $requestId,
                    'order_date' => $orderDate->toDateString(),
                    'expected_delivery_date' => $orderDate->addDays(4)->toDateString(),
                    'legacy_po_ref' => $scenario['legacy_ref'],
                    'tax_amount' => $scenario['tax'],
                    'notes' => $tag,
                    'items' => $orderItems,
                ]);
                $procurement->transitionOrder($unit, $admin, $order, 'submit');
                if ($scenario['state'] === 'PENDING') {
                    continue;
                }

                $procurement->transitionOrder($unit, $approver, $order, 'approve');
                if ($unit->po_approval_steps === 2) {
                    $procurement->transitionOrder($unit, $owner, $order, 'approve');
                }
                if ($scenario['state'] === 'APPROVED_ONLY') {
                    continue;
                }

                $procurement->receive($unit, $admin, $order, [
                    'received_date' => $invoiceDate->toDateString(),
                    'vendor_delivery_note_no' => 'SJ/'.$scenario['ref'],
                    'notes' => $scenario['state'] === 'RECEIPT_PARTIAL'
                        ? 'Pengiriman tahap pertama 50%, sisa menyusul minggu depan.'
                        : 'Barang diterima sesuai kuantitas dan spesifikasi kualitas.',
                    'items' => array_map(fn (object $line): array => [
                        'purchase_order_item_id' => $line->id,
                        'qty_received' => $scenario['state'] === 'RECEIPT_PARTIAL' ? bcdiv($line->qty, '2', 2) : $line->qty,
                    ], $procurement->orderItems($order)),
                ]);

                $total = (string) DB::table('purchase_orders')->where('id', $order)->value('total_amount');
                $invoice = $procurement->invoice($unit, $order, [
                    'invoice_number' => 'INV/'.$scenario['ref'],
                    'invoice_date' => $invoiceDate->toDateString(),
                    'total_amount' => $total,
                ]);

                if (in_array($scenario['state'], ['PARTIAL', 'PAID'], true)) {
                    $procurement->pay($unit, $admin, $invoice, [
                        'payment_date' => $invoiceDate->addDays(2)->toDateString(),
                        'payment_method' => 'TRANSFER',
                        'reference_no' => 'TRF-BCA-'.$scenario['ref'],
                        'amount' => $scenario['state'] === 'PAID' ? $total : bcdiv($total, '4', 2),
                    ]);
                }
            }

            // Seed one open approved PR on BSSP so users can test PR -> PO conversion right away
            $openPrNote = 'Permintaan stok DOC & vitamin kandang periode bulan depan (siap dikonversi ke PO).';
            if (! DB::table('purchase_requests')->where('business_unit_id', $units['BSSP']->id)->where('notes', $openPrNote)->exists()) {
                $bsspAdmin = User::query()->where('email', 'bssp@bangkit.example')->firstOrFail();
                $bsspApprover = User::query()->where('email', 'approver.bssp@bangkit.example')->firstOrFail();
                $openPr = $procurement->createRequest($units['BSSP'], $bsspAdmin, [
                    'request_date' => $today->subDay()->toDateString(),
                    'notes' => $openPrNote,
                    'items' => [
                        ['item_id' => $items['DOC-FS'], 'qty' => '80.00', 'uom' => 'Box'],
                        ['item_id' => $items['OVK-NDIB'], 'qty' => '150.00', 'uom' => 'Pcs'],
                    ],
                ]);
                $procurement->transitionRequest($units['BSSP'], $openPr, 'submit');
                $procurement->transitionRequest($units['BSSP'], $openPr, 'approve');
            }

            // Realistic Legacy PO Archive rows (isolated read-only table)
            foreach ([
                ['PT Bangkit Setia Sentosa Primatama', 'MAC-BSSP-2026-0412', 'PT Sumber Pakan Nusantara', 5, '186500000.00', 'Closed / Lunas (Arsip Macro)'],
                ['PT Gemilang Setia Sejahtera', 'MAC-GSS-2026-0198', 'PT Kemas Dingin Perkasa', 4, '38400000.00', 'Closed / Lunas (Arsip Macro)'],
                ['PT Mustika Mitra Mandiri', 'MAC-MMM-2026-0305', 'CV Logistik Rantai Dingin', 3, '27750000.00', 'Closed / Lunas (Arsip Macro)'],
                ['PT Bangkit Mitra Unggas', 'MAC-BMU-2026-0619', 'PT Gemilang Setia Sejahtera', 2, '112000000.00', 'Closed / Settled Intercompany'],
            ] as [$unitName, $number, $vendorName, $monthsAgo, $amount, $statusNote]) {
                if (! DB::table('legacy_purchase_orders')->where('legacy_po_number', $number)->exists()) {
                    DB::table('legacy_purchase_orders')->insert([
                        'business_unit_name' => $unitName,
                        'legacy_po_number' => $number,
                        'vendor_name' => $vendorName,
                        'po_date' => $today->subMonths($monthsAgo)->toDateString(),
                        'total_amount' => $amount,
                        'status_note' => $statusNote,
                        'imported_at' => $now,
                    ]);
                }
            }

            // Realistic Commercial Leads from Company Profile
            foreach ([
                [
                    'name' => 'Hendra Wijaya',
                    'company' => 'CV Dapur Nusantara Katering',
                    'email' => 'procurement@dapurnusantara.example',
                    'phone' => '0812-8841-2209',
                    'product' => 'SBB',
                    'message' => 'Mohon penawaran harga kontrak bulanan untuk kebutuhan 1.500 kg SBB per minggu pengiriman Jakarta Selatan.',
                ],
                [
                    'name' => 'Siti Rahmawati',
                    'company' => 'Restoran Ayam Bakar Rasa Kita',
                    'email' => 'siti.r@rasakita.example',
                    'phone' => '0813-9021-4470',
                    'product' => 'SBL',
                    'message' => 'Kami mencari suplai tetap karkas SBL ukuran 1.0-1.1 kg untuk 6 cabang restoran di Tangerang dan Bekasi.',
                ],
                [
                    'name' => 'Budi Santoso',
                    'company' => 'Pasar Induk Segar Bersama',
                    'email' => 'budi.santoso@segarbersama.example',
                    'phone' => '0811-7752-1830',
                    'product' => 'LIVE_BIRD',
                    'message' => 'Tertarik pengambilan rutin Live Bird bobot 1.5 kg langsung dari jadwal panen mingguan.',
                ],
            ] as $lead) {
                if (! DB::table('leads')->where('email', $lead['email'])->exists()) {
                    DB::table('leads')->insert([...$lead, 'created_at' => $now, 'updated_at' => $now]);
                }
            }
        });
    }
}
