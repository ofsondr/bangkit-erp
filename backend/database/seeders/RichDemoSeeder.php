<?php

namespace Database\Seeders;

use App\Models\User;
use App\Services\CustomerPurchaseOrders;
use App\Services\ItemClassification;
use App\Services\Procurement;
use App\Services\Sales;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class RichDemoSeeder extends Seeder
{
    public function run(
        Procurement $procurement,
        Sales $sales,
        CustomerPurchaseOrders $customerPurchaseOrders,
    ): void {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('RichDemoSeeder hanya dapat dijalankan pada environment local atau testing.');
        }

        if (! DB::table('business_units')->exists()) {
            $this->call(DemoSeeder::class);
        }

        $this->call([
            DemoTransactionsSeeder::class,
            OrderToCashDemoSeeder::class,
            InventoryDemoSeeder::class,
            CustomerPurchaseOrderDemoSeeder::class,
        ]);

        $today = CarbonImmutable::today(config('app.timezone'));
        $currStart = $today->startOfMonth();
        $prevStart = $today->subMonthNoOverflow()->startOfMonth();
        $prevEnd = $prevStart->endOfMonth();

        $currDate = static function (int $daysAgo) use ($today, $currStart): string {
            $candidate = $today->subDays($daysAgo);

            return ($candidate->lessThan($currStart) ? $currStart : $candidate)->toDateString();
        };
        $prevDate = static function (int $dayOfMonth) use ($prevStart, $prevEnd): string {
            $candidate = $prevStart->addDays(max(0, $dayOfMonth - 1));

            return ($candidate->greaterThan($prevEnd) ? $prevEnd : $candidate)->toDateString();
        };

        $owner = User::query()->where('email', 'owner@bangkit.example')->where('role', 'OWNER')->firstOrFail();
        $superuser = User::query()->where('role', 'SUPERADMIN')->firstOrFail();

        DB::transaction(function () use (
            $procurement,
            $sales,
            $customerPurchaseOrders,
            $today,
            $currDate,
            $prevDate,
            $owner,
            $superuser,
        ): void {
            $now = now();
            $units = DB::table('business_units')
                ->whereIn('code', ['BSSP', 'GSS', 'MMM', 'BMU'])
                ->orderBy('id')
                ->lockForUpdate()
                ->get()
                ->keyBy('code');

            if ($units->count() !== 4) {
                throw new RuntimeException('Empat entitas Bangkit Corp (BSSP, GSS, MMM, BMU) harus tersedia.');
            }

            $admins = [];
            $approvers = [];
            foreach (['BSSP', 'GSS', 'MMM', 'BMU'] as $code) {
                $prefix = strtolower($code);
                $admins[$code] = User::query()
                    ->where('email', $prefix.'@bangkit.example')
                    ->where('business_unit_id', $units[$code]->id)
                    ->where('role', 'ADMIN_UNIT')
                    ->firstOrFail();
                $approvers[$code] = User::query()
                    ->where('email', 'approver.'.$prefix.'@bangkit.example')
                    ->where('business_unit_id', $units[$code]->id)
                    ->where('role', 'APPROVER')
                    ->firstOrFail();
            }

            $this->seedMasterData($now);

            $vendors = DB::table('vendors')->pluck('id', 'code');
            $items = DB::table('items')->pluck('id', 'sku');
            $terms = DB::table('payment_terms')->pluck('id', 'name');

            $customers = $this->seedCustomers($sales, $units, $admins);

            $this->seedAdditionalPurchaseRequests($procurement, $units, $admins, $items, $currDate, $prevDate);
            $this->seedRichProcurement(
                $procurement,
                $units,
                $admins,
                $approvers,
                $owner,
                $vendors,
                $items,
                $terms,
                $currDate,
                $prevDate,
            );
            $this->seedIntercompanySales($sales, $units, $admins, $currDate, $prevDate);
            $this->seedRichExternalSales($sales, $units, $admins, $customers, $items, $today, $currDate, $prevDate);
            $this->seedRichCustomerPurchaseOrders(
                $customerPurchaseOrders,
                $sales,
                $units,
                $admins,
                $customers,
                $items,
                $today,
                $currDate,
            );
            $this->seedRichStockTransfers($units, $items, $superuser, $currDate, $prevDate);
        });
    }

    private function seedMasterData(mixed $now): void
    {
        foreach ([
            [
                'code' => 'EXT-MARINASI',
                'name' => 'PT Bumbu Olah Nusantara',
                'npwp' => '01.884.210.9-412.000',
                'is_pkp' => true,
                'default_tax_code' => 'STANDARD',
                'address' => 'Kawasan Industri Delta Silicon 3 Blok F2, Cikarang, Kab. Bekasi',
                'phone' => '021-89912440',
                'bank_account' => 'Bank BCA 7740-2218-90 a.n. PT Bumbu Olah Nusantara',
            ],
            [
                'code' => 'EXT-FARM-EQ',
                'name' => 'PT Sarana Kandang Prima',
                'npwp' => '02.405.918.3-403.000',
                'is_pkp' => true,
                'default_tax_code' => 'STANDARD',
                'address' => 'Jl. Raya Gunung Putri No. 88, Kab. Bogor, Jawa Barat',
                'phone' => '021-8674112',
                'bank_account' => 'Bank Mandiri 133-00-1288410-5 a.n. PT Sarana Kandang Prima',
            ],
            [
                'code' => 'EXT-COLD-2',
                'name' => 'PT Prima Cold Storage Indonesia',
                'npwp' => '01.771.609.5-415.000',
                'is_pkp' => true,
                'default_tax_code' => 'STANDARD',
                'address' => 'Pergudangan Bandara Mas Blok A8, Neglasari, Kota Tangerang',
                'phone' => '021-55910820',
                'bank_account' => 'Bank BNI 0941-5512-08 a.n. PT Prima Cold Storage Indonesia',
            ],
            [
                'code' => 'EXT-PLASMA',
                'name' => 'CV Mitra Plasma Kandang Bogor',
                'npwp' => '03.612.840.1-403.000',
                'is_pkp' => false,
                'default_tax_code' => 'EXEMPT',
                'address' => 'Jl. Raya Jonggol Km. 9, Sukamakmur, Kab. Bogor',
                'phone' => '021-89932018',
                'bank_account' => 'Bank BRI 0384-01-004912-30-9 a.n. CV Mitra Plasma Kandang Bogor',
            ],
        ] as $vendor) {
            if (! DB::table('vendors')->where('code', $vendor['code'])->exists()) {
                DB::table('vendors')->insert([
                    ...$vendor,
                    'is_internal' => false,
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        foreach ([
            ['BONELESS-DADA', 'Fillet Dada Ayam Boneless Skinless (1 kg)', 'SBB_SBL', ItemClassification::SALES_GOODS, true, 'EXEMPT', 'Kg'],
            ['MAR-SPICY', 'Ayam Marinasi Bumbu Rempah Siap Masak', 'OTHER', ItemClassification::SALES_GOODS, true, 'STANDARD', 'Kg'],
            ['NUGGET-PRO', 'Olahan Ayam Crispy Foodservice Pack', 'OTHER', ItemClassification::SALES_GOODS, true, 'STANDARD', 'Kg'],
            ['EQ-NIPPLE', 'Nipple Drinker & Regulator Kandang Close House', 'OTHER', ItemClassification::CONSUMABLE, true, 'STANDARD', 'Pcs'],
            ['PACK-THERMO', 'Styrofoam Box Cold Chain 20 kg', 'PACKAGING', ItemClassification::RAW_MATERIAL, true, 'STANDARD', 'Box'],
        ] as [$sku, $name, $category, $itemType, $isPurchasable, $taxCode, $uom]) {
            if (! DB::table('items')->where('sku', $sku)->exists()) {
                DB::table('items')->insert([
                    'sku' => $sku,
                    'name' => $name,
                    'category' => $category,
                    'item_type' => $itemType,
                    'is_sellable' => ItemClassification::isSellableType($itemType),
                    'is_purchasable' => $isPurchasable,
                    'tax_code' => $taxCode,
                    'default_uom' => $uom,
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }
    }

    /**
     * @param  Collection<string, object>  $units
     * @param  array<string, User>  $admins
     * @return array<string, array<string, object>>
     */
    private function seedCustomers(Sales $sales, $units, array $admins): array
    {
        $definitions = [
            'BMU' => [
                [
                    'code' => 'CUST-HORECA-01',
                    'name' => 'PT Boga Rasa Nusantara',
                    'npwp' => '01.912.440.7-015.000',
                    'is_pkp' => true,
                    'default_tax_code' => 'STANDARD',
                    'phone' => '021-75904412',
                    'address' => 'Jl. Kemang Raya No. 72, Jakarta Selatan',
                ],
                [
                    'code' => 'CUST-RETAIL-02',
                    'name' => 'PT Segar Makmur Supermarket',
                    'npwp' => '02.318.904.1-411.000',
                    'is_pkp' => true,
                    'default_tax_code' => 'STANDARD',
                    'phone' => '021-53129044',
                    'address' => 'CBD BSD City Kav. 14, Tangerang Selatan',
                ],
                [
                    'code' => 'CUST-CATER-03',
                    'name' => 'CV Dapur Katering Prima',
                    'npwp' => '03.449.120.5-062.000',
                    'is_pkp' => true,
                    'default_tax_code' => 'STANDARD',
                    'phone' => '021-83701190',
                    'address' => 'Jl. Tebet Barat Dalam Raya No. 19, Jakarta Selatan',
                ],
                [
                    'code' => 'CUST-PASAR-04',
                    'name' => 'UD Berkah Unggas Pasar Induk',
                    'npwp' => '04.112.780.3-007.000',
                    'is_pkp' => false,
                    'default_tax_code' => 'EXEMPT',
                    'phone' => '0812-9044-1180',
                    'address' => 'Los Unggas Blok C No. 12, Pasar Induk Kramat Jati, Jakarta Timur',
                ],
                [
                    'code' => 'CUST-HOTEL-05',
                    'name' => 'PT Grand Harmoni Hospitality',
                    'npwp' => '01.605.331.8-022.000',
                    'is_pkp' => true,
                    'default_tax_code' => 'STANDARD',
                    'phone' => '021-29881000',
                    'address' => 'Jl. Jenderal Sudirman Kav. 45, Jakarta Pusat',
                ],
            ],
            'GSS' => [
                [
                    'code' => 'CUST-GSS-EXT-01',
                    'name' => 'PT Mitra Kuliner Tangerang',
                    'npwp' => '02.881.142.6-415.000',
                    'is_pkp' => true,
                    'default_tax_code' => 'STANDARD',
                    'phone' => '021-55789120',
                    'address' => 'Jl. MH Thamrin No. 25, Cikokol, Kota Tangerang',
                ],
                [
                    'code' => 'CUST-GSS-EXT-02',
                    'name' => 'CV Ayam Segar Banten',
                    'npwp' => '03.290.514.2-401.000',
                    'is_pkp' => false,
                    'default_tax_code' => 'EXEMPT',
                    'phone' => '0254-208411',
                    'address' => 'Jl. Raya Serang - Pandeglang Km. 6, Kota Serang',
                ],
            ],
            'MMM' => [
                [
                    'code' => 'CUST-MMM-EXT-01',
                    'name' => 'PT Sentra Pangan Bekasi',
                    'npwp' => '01.745.820.9-432.000',
                    'is_pkp' => true,
                    'default_tax_code' => 'STANDARD',
                    'phone' => '021-88954012',
                    'address' => 'Jl. Ahmad Yani No. 110, Bekasi Selatan, Kota Bekasi',
                ],
            ],
            'BSSP' => [
                [
                    'code' => 'CUST-BSSP-EXT-01',
                    'name' => 'CV Niaga Unggas Bogor',
                    'npwp' => '03.511.294.4-403.000',
                    'is_pkp' => false,
                    'default_tax_code' => 'EXEMPT',
                    'phone' => '0251-8329140',
                    'address' => 'Jl. Raya Tajur No. 55, Bogor Timur, Kota Bogor',
                ],
            ],
        ];

        $result = [];
        foreach ($definitions as $unitCode => $list) {
            $unit = $units[$unitCode];
            foreach ($list as $payload) {
                $existing = DB::table('customers')
                    ->where('business_unit_id', $unit->id)
                    ->where('code', $payload['code'])
                    ->first();

                $result[$unitCode][$payload['code']] = $existing
                    ?? $sales->post($unit, $admins[$unitCode]->id, 'customer', $payload);
            }
        }

        return $result;
    }

    private function seedAdditionalPurchaseRequests(
        Procurement $procurement,
        $units,
        array $admins,
        $items,
        callable $currDate,
        callable $prevDate,
    ): void {
        $requests = [
            [
                'unit' => 'GSS',
                'date' => $currDate(3),
                'status' => 'SUBMITTED',
                'notes' => '[RICH-PR-GSS-01] Permintaan tambahan styrofoam cold chain dan plastik vacuum minggu berjalan.',
                'items' => [
                    ['item_id' => $items['PACK-THERMO'], 'qty' => '180.00', 'uom' => 'Box'],
                    ['item_id' => $items['PACK-VAC'], 'qty' => '220.00', 'uom' => 'Box'],
                ],
            ],
            [
                'unit' => 'MMM',
                'date' => $currDate(2),
                'status' => 'APPROVED',
                'notes' => '[RICH-PR-MMM-02] Pengajuan stok ayam marinasi & olahan crispy siap dikonversi menjadi PO.',
                'items' => [
                    ['item_id' => $items['MAR-SPICY'], 'qty' => '350.00', 'uom' => 'Kg'],
                    ['item_id' => $items['NUGGET-PRO'], 'qty' => '200.00', 'uom' => 'Kg'],
                ],
            ],
            [
                'unit' => 'BMU',
                'date' => $currDate(1),
                'status' => 'DRAFT',
                'notes' => '[RICH-PR-BMU-03] Draf permintaan pengisian ulang cold storage untuk kontrak HORECA bulan depan.',
                'items' => [
                    ['item_id' => $items['BONELESS-DADA'], 'qty' => '600.00', 'uom' => 'Kg'],
                    ['item_id' => $items['PACK-THERMO'], 'qty' => '120.00', 'uom' => 'Box'],
                ],
            ],
            [
                'unit' => 'BSSP',
                'date' => $prevDate(18),
                'status' => 'REJECTED',
                'notes' => '[RICH-PR-BSSP-04] Pengajuan peralatan kandang tambahan ditunda ke kuartal berikutnya.',
                'items' => [
                    ['item_id' => $items['EQ-NIPPLE'], 'qty' => '500.00', 'uom' => 'Pcs'],
                ],
            ],
        ];

        foreach ($requests as $entry) {
            $unit = $units[$entry['unit']];
            if (DB::table('purchase_requests')->where('business_unit_id', $unit->id)->where('notes', $entry['notes'])->exists()) {
                continue;
            }

            $prId = $procurement->createRequest($unit, $admins[$entry['unit']], [
                'request_date' => $entry['date'],
                'notes' => $entry['notes'],
                'items' => $entry['items'],
            ]);

            if (in_array($entry['status'], ['SUBMITTED', 'APPROVED', 'REJECTED'], true)) {
                $procurement->transitionRequest($unit, $prId, 'submit');
            }
            if ($entry['status'] === 'APPROVED') {
                $procurement->transitionRequest($unit, $prId, 'approve');
            } elseif ($entry['status'] === 'REJECTED') {
                $procurement->transitionRequest($unit, $prId, 'reject');
            }
        }
    }

    private function seedRichProcurement(
        Procurement $procurement,
        $units,
        array $admins,
        array $approvers,
        User $owner,
        $vendors,
        $items,
        $terms,
        callable $currDate,
        callable $prevDate,
    ): void {
        $scenarios = [
            [
                'ref' => 'RICH-PO-BSSP-PREV-01',
                'unit' => 'BSSP',
                'vendor' => 'EXT-FARM-EQ',
                'term' => 'Net 14',
                'order_date' => $prevDate(6),
                'receipt_date' => $prevDate(9),
                'invoice_date' => $prevDate(10),
                'payment_date' => $prevDate(20),
                'site' => 'KANDANG_A',
                'warehouse' => 'GUDANG_PAKAN',
                'state' => 'PAID',
                'payment_method' => 'TRANSFER',
                'creditable' => true,
                'tax_invoice_no' => '010.008-26.900101',
                'notes' => 'Pengadaan nipple drinker close house dan pakan starter bulan lalu.',
                'lines' => [
                    ['EQ-NIPPLE', '300', 'Pcs', '38000'],
                    ['FEED-BR1', '180', 'Sak', '412000'],
                ],
            ],
            [
                'ref' => 'RICH-PO-BSSP-PREV-02',
                'unit' => 'BSSP',
                'vendor' => 'EXT-PLASMA',
                'term' => 'Net 7',
                'order_date' => $prevDate(10),
                'receipt_date' => $prevDate(12),
                'invoice_date' => $prevDate(12),
                'payment_date' => $prevDate(18),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'PAID',
                'payment_method' => 'TRANSFER',
                'creditable' => false,
                'tax_invoice_no' => null,
                'notes' => 'Panen kemitraan Live Bird plasma untuk suplai hub distribusi dan broker.',
                'lines' => [
                    ['LIVE-BIRD', '3200', 'Ekor', '22500'],
                ],
            ],
            [
                'ref' => 'RICH-PO-GSS-PREV-01',
                'unit' => 'GSS',
                'vendor' => 'EXT-PLASMA',
                'term' => 'Net 14',
                'order_date' => $prevDate(5),
                'receipt_date' => $prevDate(7),
                'invoice_date' => $prevDate(8),
                'payment_date' => $prevDate(19),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'PAID',
                'payment_method' => 'TRANSFER',
                'creditable' => false,
                'tax_invoice_no' => null,
                'notes' => 'Suplai karkas SBB, SBL, dan fillet dada untuk operasional RPA Cikupa.',
                'lines' => [
                    ['SBB', '6000', 'Kg', '31000'],
                    ['SBL', '5500', 'Kg', '34500'],
                    ['BONELESS-DADA', '2500', 'Kg', '46500'],
                ],
            ],
            [
                'ref' => 'RICH-PO-GSS-PREV-02',
                'unit' => 'GSS',
                'vendor' => 'EXT-MARINASI',
                'term' => 'Net 14',
                'order_date' => $prevDate(9),
                'receipt_date' => $prevDate(11),
                'invoice_date' => $prevDate(12),
                'payment_date' => $prevDate(22),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'PAID',
                'payment_method' => 'TRANSFER',
                'creditable' => true,
                'tax_invoice_no' => '010.008-26.900102',
                'notes' => 'Pengadaan ayam marinasi bumbu rempah dan kemasan cold chain bulan lalu.',
                'lines' => [
                    ['MAR-SPICY', '2000', 'Kg', '44000'],
                    ['PACK-THERMO', '220', 'Box', '62000'],
                ],
            ],
            [
                'ref' => 'RICH-PO-MMM-PREV-01',
                'unit' => 'MMM',
                'vendor' => 'EXT-MARINASI',
                'term' => 'Net 14',
                'order_date' => $prevDate(7),
                'receipt_date' => $prevDate(10),
                'invoice_date' => $prevDate(11),
                'payment_date' => $prevDate(21),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'PAID',
                'payment_method' => 'TRANSFER',
                'creditable' => true,
                'tax_invoice_no' => '010.008-26.900103',
                'notes' => 'Suplai SBL, ayam marinasi, dan olahan crispy RPA Narogong bulan lalu.',
                'lines' => [
                    ['SBL', '2600', 'Kg', '34000'],
                    ['MAR-SPICY', '900', 'Kg', '43500'],
                    ['NUGGET-PRO', '1100', 'Kg', '51000'],
                ],
            ],
            [
                'ref' => 'RICH-PO-MMM-PREV-02',
                'unit' => 'MMM',
                'vendor' => 'EXT-PACK',
                'term' => 'Net 30',
                'order_date' => $prevDate(14),
                'receipt_date' => $prevDate(16),
                'invoice_date' => $prevDate(17),
                'payment_date' => $prevDate(25),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'PARTIAL',
                'payment_method' => 'GIRO',
                'creditable' => true,
                'tax_invoice_no' => '010.008-26.900104',
                'notes' => 'Pengadaan plastik vacuum dan styrofoam box RPA Narogong.',
                'lines' => [
                    ['PACK-VAC', '500', 'Box', '47500'],
                    ['PACK-THERMO', '160', 'Box', '61500'],
                ],
            ],
            [
                'ref' => 'RICH-PO-BMU-PREV-01',
                'unit' => 'BMU',
                'vendor' => 'INT-GSS',
                'term' => 'Net 14',
                'order_date' => $prevDate(8),
                'receipt_date' => $prevDate(10),
                'invoice_date' => $prevDate(11),
                'payment_date' => $prevDate(22),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'PAID',
                'payment_method' => 'TRANSFER',
                'creditable' => true,
                'tax_invoice_no' => '010.008-26.900105',
                'notes' => 'PO Intercompany suplai SBB, SBL, dan fillet dada dari GSS bulan lalu.',
                'lines' => [
                    ['SBB', '2400', 'Kg', '33000'],
                    ['SBL', '1800', 'Kg', '36500'],
                    ['BONELESS-DADA', '1200', 'Kg', '48000'],
                ],
            ],
            [
                'ref' => 'RICH-PO-BMU-PREV-02',
                'unit' => 'BMU',
                'vendor' => 'EXT-MARINASI',
                'term' => 'Net 14',
                'order_date' => $prevDate(11),
                'receipt_date' => $prevDate(13),
                'invoice_date' => $prevDate(14),
                'payment_date' => $prevDate(24),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'PAID',
                'payment_method' => 'TRANSFER',
                'creditable' => true,
                'tax_invoice_no' => '010.008-26.900106',
                'notes' => 'Pengadaan produk olahan marinasi dan nugget foodservice untuk hub BMU bulan lalu.',
                'lines' => [
                    ['MAR-SPICY', '1600', 'Kg', '44500'],
                    ['NUGGET-PRO', '1400', 'Kg', '52000'],
                    ['PACK-THERMO', '250', 'Box', '62000'],
                ],
            ],
            [
                'ref' => 'RICH-PO-BSSP-CURR-01',
                'unit' => 'BSSP',
                'vendor' => 'EXT-OVK',
                'term' => 'Net 14',
                'order_date' => $currDate(12),
                'receipt_date' => $currDate(10),
                'invoice_date' => $currDate(9),
                'payment_date' => $currDate(4),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'PAID',
                'payment_method' => 'TRANSFER',
                'creditable' => true,
                'tax_invoice_no' => '010.008-26.900201',
                'notes' => 'Pengadaan vaksin ND-IB dan alat kandang close house bulan berjalan.',
                'lines' => [
                    ['OVK-NDIB', '240', 'Pcs', '46000'],
                    ['EQ-NIPPLE', '150', 'Pcs', '38500'],
                ],
            ],
            [
                'ref' => 'RICH-PO-GSS-CURR-01',
                'unit' => 'GSS',
                'vendor' => 'EXT-PACK',
                'term' => 'Net 30',
                'order_date' => $currDate(11),
                'receipt_date' => $currDate(8),
                'invoice_date' => $currDate(7),
                'payment_date' => $currDate(3),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'PARTIAL',
                'payment_method' => 'TRANSFER',
                'creditable' => true,
                'tax_invoice_no' => '010.008-26.900202',
                'notes' => 'Stok plastik vacuum & styrofoam box RPA Cikupa periode bulan berjalan.',
                'lines' => [
                    ['PACK-VAC', '320', 'Box', '48000'],
                    ['PACK-THERMO', '180', 'Box', '62500'],
                ],
            ],
            [
                'ref' => 'RICH-PO-MMM-CURR-01',
                'unit' => 'MMM',
                'vendor' => 'EXT-COLD-2',
                'term' => 'Net 14',
                'order_date' => $currDate(10),
                'receipt_date' => $currDate(7),
                'invoice_date' => $currDate(6),
                'payment_date' => $currDate(2),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'PAID',
                'payment_method' => 'TRANSFER',
                'creditable' => true,
                'tax_invoice_no' => '010.008-26.900203',
                'notes' => 'Sewa armada rantai dingin dan kemasan vacuum untuk distribusi Bekasi.',
                'lines' => [
                    ['LOG-COLD', '14', 'Trip', '1900000'],
                    ['PACK-VAC', '160', 'Box', '48000'],
                ],
            ],
            [
                'ref' => 'RICH-PO-BMU-CURR-01',
                'unit' => 'BMU',
                'vendor' => 'EXT-MARINASI',
                'term' => 'Net 14',
                'order_date' => $currDate(13),
                'receipt_date' => $currDate(10),
                'invoice_date' => $currDate(9),
                'payment_date' => $currDate(4),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'PARTIAL',
                'payment_method' => 'TRANSFER',
                'creditable' => true,
                'tax_invoice_no' => '010.008-26.900204',
                'notes' => 'Restok ayam marinasi, nugget crispy, dan box thermal untuk permintaan akhir bulan.',
                'lines' => [
                    ['MAR-SPICY', '1800', 'Kg', '45000'],
                    ['NUGGET-PRO', '1500', 'Kg', '52500'],
                    ['PACK-THERMO', '300', 'Box', '62000'],
                ],
            ],
            [
                'ref' => 'RICH-PO-BMU-CURR-02',
                'unit' => 'BMU',
                'vendor' => 'EXT-COLD-2',
                'term' => 'Net 30',
                'order_date' => $currDate(9),
                'receipt_date' => $currDate(6),
                'invoice_date' => $currDate(5),
                'payment_date' => null,
                'site' => 'COLD_STORAGE',
                'warehouse' => 'CHILLER_01',
                'state' => 'OPEN',
                'payment_method' => null,
                'creditable' => false,
                'tax_invoice_no' => '010.008-26.900205',
                'notes' => 'Jasa logistik rantai dingin non-kreditabel sementara menunggu revisi e-Faktur.',
                'lines' => [
                    ['LOG-COLD', '12', 'Trip', '1880000'],
                ],
            ],
            [
                'ref' => 'RICH-PO-BMU-CURR-03',
                'unit' => 'BMU',
                'vendor' => 'EXT-PACK',
                'term' => 'Net 14',
                'order_date' => $currDate(6),
                'receipt_date' => $currDate(4),
                'invoice_date' => $currDate(4),
                'payment_date' => $currDate(3),
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'ADVANCE_PARTIAL',
                'payment_method' => 'TRANSFER',
                'creditable' => true,
                'tax_invoice_no' => '010.008-26.900206',
                'notes' => 'Pengadaan bertahap box styrofoam dengan uang muka (DP) 30%.',
                'lines' => [
                    ['PACK-THERMO', '200', 'Box', '62000'],
                ],
            ],
            [
                'ref' => 'RICH-PO-BSSP-DRAFT-01',
                'unit' => 'BSSP',
                'vendor' => 'EXT-PAKAN',
                'term' => 'Tempo Panen',
                'order_date' => $currDate(1),
                'receipt_date' => null,
                'invoice_date' => null,
                'payment_date' => null,
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'DRAFT',
                'payment_method' => null,
                'creditable' => true,
                'tax_invoice_no' => null,
                'notes' => 'Draf PO pakan finisher siklus panen bulan depan.',
                'lines' => [
                    ['FEED-BR2', '250', 'Sak', '406000'],
                ],
            ],
            [
                'ref' => 'RICH-PO-MMM-REJECTED-01',
                'unit' => 'MMM',
                'vendor' => 'EXT-COLD',
                'term' => 'Net 14',
                'order_date' => $currDate(5),
                'receipt_date' => null,
                'invoice_date' => null,
                'payment_date' => null,
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
                'state' => 'REJECTED',
                'payment_method' => null,
                'creditable' => false,
                'tax_invoice_no' => null,
                'notes' => 'Penawaran sewa armada tambahan untuk rute luar Jabodetabek.',
                'rejection_reason' => 'Tarif per trip melebihi pagu kontrak logistik Q4; mohon ajukan ulang dari vendor PKP.',
                'lines' => [
                    ['LOG-COLD', '10', 'Trip', '2350000'],
                ],
            ],
        ];

        foreach ($scenarios as $scenario) {
            $unit = $units[$scenario['unit']];
            $tag = '['.$scenario['ref'].'] '.$scenario['notes'];
            if (DB::table('purchase_orders')->where('business_unit_id', $unit->id)->where('notes', $tag)->exists()) {
                continue;
            }

            $admin = $admins[$scenario['unit']];
            $approver = $approvers[$scenario['unit']];
            $orderItems = array_map(fn (array $line): array => [
                'item_id' => $items[$line[0]],
                'qty' => $line[1],
                'uom' => $line[2],
                'unit_price' => $line[3],
            ], $scenario['lines']);

            $orderId = $procurement->createOrder($unit, $admin, [
                'vendor_id' => $vendors[$scenario['vendor']],
                'payment_term_id' => $terms[$scenario['term']],
                'purchase_request_id' => null,
                'order_date' => $scenario['order_date'],
                'expected_delivery_date' => CarbonImmutable::parse($scenario['order_date'])->addDays(3)->toDateString(),
                'legacy_po_ref' => null,
                'notes' => $tag,
                'items' => $orderItems,
            ]);

            if ($scenario['state'] === 'DRAFT') {
                continue;
            }

            $procurement->transitionOrder($unit, $admin, $orderId, 'submit');

            if ($scenario['state'] === 'REJECTED') {
                $procurement->transitionOrder($unit, $approver, $orderId, 'reject', $scenario['rejection_reason']);

                continue;
            }

            $procurement->transitionOrder($unit, $approver, $orderId, 'approve');
            if ($unit->po_approval_steps === 2) {
                $procurement->transitionOrder($unit, $owner, $orderId, 'approve');
            }

            $isAdvancePartial = $scenario['state'] === 'ADVANCE_PARTIAL';
            $procurement->receive($unit, $admin, $orderId, [
                'received_date' => $scenario['receipt_date'],
                'vendor_delivery_note_no' => 'SJ/'.$scenario['ref'],
                'site' => $scenario['site'],
                'warehouse' => $scenario['warehouse'],
                'notes' => $isAdvancePartial
                    ? 'Penerimaan tahap pertama 50% sesuai jadwal.'
                    : 'Barang diterima lengkap dan lolos pemeriksaan QC.',
                'items' => array_map(fn (object $line): array => [
                    'purchase_order_item_id' => $line->id,
                    'qty_received' => $isAdvancePartial ? bcdiv($line->qty, '2', 2) : $line->qty,
                ], $procurement->orderItems($orderId)),
            ]);

            $total = (string) DB::table('purchase_orders')->where('id', $orderId)->value('total_amount');
            $invoiceId = $procurement->invoice($unit, $orderId, [
                'invoice_number' => 'INV/'.$scenario['ref'],
                'input_tax_creditable' => $scenario['creditable'],
                'tax_invoice_number' => $scenario['tax_invoice_no'],
                'tax_invoice_date' => $scenario['invoice_date'],
                'invoice_date' => $scenario['invoice_date'],
                'total_amount' => $total,
            ]);

            if (in_array($scenario['state'], ['PAID', 'PARTIAL', 'ADVANCE_PARTIAL'], true)) {
                $amount = match ($scenario['state']) {
                    'PAID' => $total,
                    'ADVANCE_PARTIAL' => bcmul($total, '0.30', 2),
                    default => bcmul($total, '0.45', 2),
                };

                $procurement->pay($unit, $admin, $invoiceId, [
                    'payment_date' => $scenario['payment_date'],
                    'payment_method' => $scenario['payment_method'] ?? 'TRANSFER',
                    'reference_no' => 'PAY-'.$scenario['ref'],
                    'is_advance' => $isAdvancePartial,
                    'amount' => $amount,
                ]);
            }
        }
    }

    private function seedIntercompanySales(
        Sales $sales,
        $units,
        array $admins,
        callable $currDate,
        callable $prevDate,
    ): void {
        $conversions = [
            [
                'po_ref' => 'BMU-INT-GSS-06',
                'seller' => 'GSS',
                'ship' => true,
                'invoice' => true,
                'tax_no' => '010.008-26.ICGSS01',
                'receipt_ratio' => '0.50',
                'prev_month' => false,
            ],
            [
                'po_ref' => 'RICH-PO-BMU-PREV-01',
                'seller' => 'GSS',
                'ship' => true,
                'invoice' => true,
                'tax_no' => '010.008-26.ICGSS00',
                'receipt_ratio' => '1.00',
                'prev_month' => true,
            ],
            [
                'po_ref' => 'BMU-INT-BSSP-07',
                'seller' => 'BSSP',
                'ship' => true,
                'invoice' => true,
                'tax_no' => '080.008-26.ICBSSP1',
                'receipt_ratio' => '0.40',
                'prev_month' => false,
            ],
            [
                'po_ref' => 'BMU-INT-MMM-08',
                'seller' => 'MMM',
                'ship' => false,
                'invoice' => false,
                'tax_no' => null,
                'receipt_ratio' => null,
                'prev_month' => false,
            ],
        ];

        foreach ($conversions as $config) {
            $po = DB::table('purchase_orders')
                ->where('is_intercompany', true)
                ->where('notes', 'like', '['.$config['po_ref'].']%')
                ->first();

            if (! $po) {
                continue;
            }

            $sellerUnit = $units[$config['seller']];
            $actor = $admins[$config['seller']]->id;
            $baseDate = $config['prev_month']
                ? max($po->order_date, $prevDate(12))
                : max($po->order_date, $currDate(8));

            $order = $sales->post($sellerUnit, $actor, 'convert', ['date' => $baseDate], $po->id);

            if (! $config['ship']) {
                continue;
            }

            $shipment = DB::table('shipments')
                ->where('business_unit_id', $sellerUnit->id)
                ->where('sales_order_id', $order->id)
                ->first();

            if (! $shipment) {
                $shipmentDate = max($order->date, $config['prev_month'] ? $prevDate(13) : $currDate(7));
                $shipment = $sales->post($sellerUnit, $actor, 'ship', [
                    'date' => $shipmentDate,
                    'site' => 'MAIN',
                    'warehouse' => 'MAIN',
                ], $order->id);
            }

            if (! $config['invoice']) {
                continue;
            }

            $invoice = DB::table('sales_invoices')
                ->where('business_unit_id', $sellerUnit->id)
                ->where('shipment_id', $shipment->id)
                ->first();

            if (! $invoice) {
                $invoiceDate = max($shipment->date, $config['prev_month'] ? $prevDate(14) : $currDate(6));
                $invoice = $sales->post($sellerUnit, $actor, 'invoice', [
                    'date' => $invoiceDate,
                    'due_date' => CarbonImmutable::parse($invoiceDate)->addDays(14)->toDateString(),
                    'tax_invoice_number' => $config['tax_no'],
                    'tax_invoice_date' => $invoiceDate,
                ], $shipment->id);
            }

            if ($config['receipt_ratio'] !== null && ! DB::table('payment_receipts')->where('sales_invoice_id', $invoice->id)->exists()) {
                $receiptAmount = $config['receipt_ratio'] === '1.00'
                    ? (string) $invoice->total_amount
                    : bcmul((string) $invoice->total_amount, $config['receipt_ratio'], 2);
                $receiptDate = max($invoice->date, $config['prev_month'] ? $prevDate(22) : $currDate(2));
                $sales->post($sellerUnit, $actor, 'receipt', [
                    'date' => $receiptDate,
                    'amount' => $receiptAmount,
                ], $invoice->id);
            }
        }
    }

    private function seedRichExternalSales(
        Sales $sales,
        $units,
        array $admins,
        array $customers,
        $items,
        CarbonImmutable $today,
        callable $currDate,
        callable $prevDate,
    ): void {
        $invoicedSales = [
            [
                'unit' => 'BMU',
                'customer' => 'CUST-HORECA-01',
                'date' => $prevDate(14),
                'due_date' => $prevDate(28),
                'tax_no' => '010.008-26.BMU0001',
                'receipt_date' => $prevDate(25),
                'receipt_ratio' => '1.00',
                'items' => [
                    ['MAR-SPICY', '420', 'Kg', '56000'],
                    ['SBB', '500', 'Kg', '38500'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-RETAIL-02',
                'date' => $prevDate(16),
                'due_date' => $prevDate(28),
                'tax_no' => '010.008-26.BMU0002',
                'receipt_date' => $prevDate(27),
                'receipt_ratio' => '1.00',
                'items' => [
                    ['NUGGET-PRO', '380', 'Kg', '64000'],
                    ['BONELESS-DADA', '300', 'Kg', '54500'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-PASAR-04',
                'date' => $today->subDays(82)->toDateString(),
                'due_date' => $today->subDays(68)->toDateString(),
                'tax_no' => '080.008-26.BMU0003',
                'receipt_date' => $today->subDays(60)->toDateString(),
                'receipt_ratio' => '0.35',
                'items' => [
                    ['SBB', '240', 'Kg', '37500'],
                    ['LIVE-BIRD', '300', 'Ekor', '28500'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-CATER-03',
                'date' => $today->subDays(52)->toDateString(),
                'due_date' => $today->subDays(38)->toDateString(),
                'tax_no' => '010.008-26.BMU0004',
                'receipt_date' => null,
                'receipt_ratio' => null,
                'items' => [
                    ['MAR-SPICY', '260', 'Kg', '55500'],
                    ['BONELESS-DADA', '80', 'Kg', '54500'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-CATER-03',
                'date' => $currDate(18),
                'due_date' => $today->subDays(10)->toDateString(),
                'tax_no' => '010.008-26.BMU0005',
                'receipt_date' => $currDate(6),
                'receipt_ratio' => '0.40',
                'items' => [
                    ['NUGGET-PRO', '220', 'Kg', '64500'],
                    ['SBL', '260', 'Kg', '41500'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-HORECA-01',
                'date' => $currDate(6),
                'due_date' => $today->addDays(10)->toDateString(),
                'tax_no' => '010.008-26.BMU0006',
                'receipt_date' => $currDate(2),
                'receipt_ratio' => '0.50',
                'items' => [
                    ['MAR-SPICY', '360', 'Kg', '56500'],
                    ['NUGGET-PRO', '240', 'Kg', '65000'],
                    ['BONELESS-DADA', '280', 'Kg', '55000'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-HOTEL-05',
                'date' => $currDate(8),
                'due_date' => $today->addDays(6)->toDateString(),
                'tax_no' => '010.008-26.BMU0007',
                'receipt_date' => $currDate(3),
                'receipt_ratio' => '1.00',
                'items' => [
                    ['MAR-SPICY', '300', 'Kg', '57000'],
                    ['BONELESS-DADA', '100', 'Kg', '55000'],
                ],
            ],
            [
                'unit' => 'GSS',
                'customer' => 'CUST-GSS-EXT-01',
                'date' => $prevDate(15),
                'due_date' => $prevDate(28),
                'tax_no' => '010.008-26.GSS0001',
                'receipt_date' => $prevDate(26),
                'receipt_ratio' => '1.00',
                'items' => [
                    ['MAR-SPICY', '320', 'Kg', '54000'],
                    ['BONELESS-DADA', '250', 'Kg', '52500'],
                ],
            ],
            [
                'unit' => 'GSS',
                'customer' => 'CUST-GSS-EXT-02',
                'date' => $currDate(7),
                'due_date' => $today->addDays(7)->toDateString(),
                'tax_no' => '080.008-26.GSS0002',
                'receipt_date' => $currDate(2),
                'receipt_ratio' => '0.60',
                'items' => [
                    ['SBB', '400', 'Kg', '36500'],
                    ['SBL', '320', 'Kg', '39500'],
                ],
            ],
            [
                'unit' => 'MMM',
                'customer' => 'CUST-MMM-EXT-01',
                'date' => $prevDate(16),
                'due_date' => $prevDate(27),
                'tax_no' => '010.008-26.MMM0001',
                'receipt_date' => $prevDate(25),
                'receipt_ratio' => '1.00',
                'items' => [
                    ['NUGGET-PRO', '300', 'Kg', '62000'],
                    ['MAR-SPICY', '240', 'Kg', '54500'],
                ],
            ],
            [
                'unit' => 'MMM',
                'customer' => 'CUST-MMM-EXT-01',
                'date' => $currDate(5),
                'due_date' => $today->addDays(9)->toDateString(),
                'tax_no' => '010.008-26.MMM0002',
                'receipt_date' => $currDate(1),
                'receipt_ratio' => '0.50',
                'items' => [
                    ['NUGGET-PRO', '260', 'Kg', '63000'],
                    ['SBL', '350', 'Kg', '40500'],
                ],
            ],
            [
                'unit' => 'BSSP',
                'customer' => 'CUST-BSSP-EXT-01',
                'date' => $prevDate(17),
                'due_date' => $prevDate(24),
                'tax_no' => '080.008-26.BSSP001',
                'receipt_date' => $prevDate(23),
                'receipt_ratio' => '1.00',
                'items' => [
                    ['LIVE-BIRD', '600', 'Ekor', '26500'],
                ],
            ],
            [
                'unit' => 'BSSP',
                'customer' => 'CUST-BSSP-EXT-01',
                'date' => $currDate(6),
                'due_date' => $today->addDays(5)->toDateString(),
                'tax_no' => '080.008-26.BSSP002',
                'receipt_date' => $currDate(2),
                'receipt_ratio' => '0.50',
                'items' => [
                    ['LIVE-BIRD', '450', 'Ekor', '27000'],
                ],
            ],
        ];

        foreach ($invoicedSales as $sale) {
            $unit = $units[$sale['unit']];
            if (DB::table('sales_invoices')->where('business_unit_id', $unit->id)->where('tax_invoice_number', $sale['tax_no'])->exists()) {
                continue;
            }

            $actor = $admins[$sale['unit']]->id;
            $customer = $customers[$sale['unit']][$sale['customer']];
            $order = $sales->post($unit, $actor, 'order', [
                'date' => $sale['date'],
                'customer_id' => $customer->id,
                'items' => array_map(fn (array $line): array => [
                    'item_id' => $items[$line[0]],
                    'qty' => $line[1],
                    'uom' => $line[2],
                    'unit_price' => $line[3],
                ], $sale['items']),
            ]);

            $shipment = $sales->post($unit, $actor, 'ship', [
                'date' => $sale['date'],
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
            ], $order->id);

            $invoice = $sales->post($unit, $actor, 'invoice', [
                'date' => $sale['date'],
                'due_date' => $sale['due_date'],
                'tax_invoice_number' => $sale['tax_no'],
                'tax_invoice_date' => $sale['date'],
            ], $shipment->id);

            if ($sale['receipt_ratio'] !== null) {
                $amount = $sale['receipt_ratio'] === '1.00'
                    ? (string) $invoice->total_amount
                    : bcmul((string) $invoice->total_amount, $sale['receipt_ratio'], 2);

                $sales->post($unit, $actor, 'receipt', [
                    'date' => max($invoice->date, $sale['receipt_date']),
                    'amount' => $amount,
                ], $invoice->id);
            }
        }

        $returns = [
            [
                'unit' => 'BMU',
                'customer' => 'CUST-RETAIL-02',
                'date' => $currDate(4),
                'reason' => '[RICH-RT-BMU-01] Kemasan vakum rusak saat bongkar muat cabang supermarket.',
                'items' => [
                    ['MAR-SPICY', '40', 'Kg', '56000'],
                ],
            ],
            [
                'unit' => 'GSS',
                'customer' => 'CUST-GSS-EXT-01',
                'date' => $currDate(3),
                'reason' => '[RICH-RT-GSS-02] Selisih spesifikasi ukuran potongan karkas pada penerimaan pelanggan.',
                'items' => [
                    ['SBB', '50', 'Kg', '37000'],
                ],
            ],
        ];

        foreach ($returns as $ret) {
            $unit = $units[$ret['unit']];
            if (DB::table('sales_returns')->where('business_unit_id', $unit->id)->where('reason', $ret['reason'])->exists()) {
                continue;
            }

            $actor = $admins[$ret['unit']]->id;
            $customer = $customers[$ret['unit']][$ret['customer']];
            $order = $sales->post($unit, $actor, 'order', [
                'date' => $ret['date'],
                'customer_id' => $customer->id,
                'items' => array_map(fn (array $line): array => [
                    'item_id' => $items[$line[0]],
                    'qty' => $line[1],
                    'uom' => $line[2],
                    'unit_price' => $line[3],
                ], $ret['items']),
            ]);

            $shipment = $sales->post($unit, $actor, 'ship', [
                'date' => $ret['date'],
                'site' => 'MAIN',
                'warehouse' => 'MAIN',
            ], $order->id);

            $sales->post($unit, $actor, 'sale-return', [
                'date' => $ret['date'],
                'reason' => $ret['reason'],
            ], $shipment->id);
        }
    }

    private function seedRichCustomerPurchaseOrders(
        CustomerPurchaseOrders $service,
        Sales $sales,
        $units,
        array $admins,
        array $customers,
        $items,
        CarbonImmutable $today,
        callable $currDate,
    ): void {
        $cpos = [
            [
                'unit' => 'BMU',
                'customer' => 'CUST-HORECA-01',
                'po_number' => 'PO-BRN-2026-101',
                'date' => $currDate(2),
                'requested_delivery_date' => $today->addDays(2)->toDateString(),
                'attachment' => ['name' => 'PO-BRN-2026-101-boga-rasa.pdf'],
                'action' => 'receive_only',
                'items' => [
                    ['SBB', '180', 'Kg', '38500'],
                    ['MAR-SPICY', '120', 'Kg', '56500'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-HOTEL-05',
                'po_number' => 'PO-GHH-2026-204',
                'date' => $currDate(1),
                'requested_delivery_date' => $today->addDays(3)->toDateString(),
                'attachment' => ['name' => 'PO-GHH-2026-204-grand-harmoni.pdf'],
                'action' => 'receive_only',
                'items' => [
                    ['BONELESS-DADA', '150', 'Kg', '55000'],
                    ['NUGGET-PRO', '100', 'Kg', '65000'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-RETAIL-02',
                'po_number' => 'PO-SMS-2026-308',
                'date' => $currDate(3),
                'requested_delivery_date' => $today->addDays(1)->toDateString(),
                'attachment' => ['name' => 'PO-SMS-2026-308-segar-makmur.pdf'],
                'action' => 'validate',
                'items' => [
                    ['SBL', '200', 'Kg', '41500'],
                    ['MAR-SPICY', '140', 'Kg', '56000'],
                    ['BONELESS-DADA', '60', 'Kg', '55000'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-HORECA-01',
                'po_number' => 'PO-BRN-2026-102',
                'date' => $currDate(2),
                'requested_delivery_date' => $today->addDays(2)->toDateString(),
                'attachment' => ['name' => 'PO-BRN-2026-102-boga-rasa.pdf'],
                'action' => 'validate',
                'items' => [
                    ['NUGGET-PRO', '110', 'Kg', '64500'],
                    ['SBB', '160', 'Kg', '38500'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-RETAIL-02',
                'po_number' => 'PO-SMS-2026-301',
                'date' => $currDate(4),
                'requested_delivery_date' => $today->toDateString(),
                'attachment' => ['name' => 'PO-SMS-2026-301-segar-makmur.pdf'],
                'action' => 'convert_and_bill',
                'tax_no' => '010.008-26.CPO0301',
                'receipt_ratio' => '0.50',
                'items' => [
                    ['MAR-SPICY', '180', 'Kg', '56000'],
                    ['BONELESS-DADA', '140', 'Kg', '54500'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-HOTEL-05',
                'po_number' => 'PO-GHH-2026-201',
                'date' => $currDate(5),
                'requested_delivery_date' => $today->toDateString(),
                'attachment' => ['name' => 'PO-GHH-2026-201-grand-harmoni.pdf'],
                'action' => 'convert_and_bill',
                'tax_no' => '010.008-26.CPO0201',
                'receipt_ratio' => '1.00',
                'items' => [
                    ['NUGGET-PRO', '130', 'Kg', '65000'],
                    ['BONELESS-DADA', '70', 'Kg', '55000'],
                ],
            ],
            [
                'unit' => 'BMU',
                'customer' => 'CUST-CATER-03',
                'po_number' => 'PO-CP-2026-099',
                'date' => $currDate(4),
                'requested_delivery_date' => $today->addDays(1)->toDateString(),
                'attachment' => ['name' => 'PO-CP-2026-099-dapur-katering.pdf'],
                'action' => 'reject',
                'reason' => 'Pelanggan masih memiliki tagihan jatuh tempo dan harga pengajuan di bawah kontrak Q4.',
                'items' => [
                    ['SBB', '100', 'Kg', '34000'],
                ],
            ],
            [
                'unit' => 'GSS',
                'customer' => 'CUST-GSS-EXT-01',
                'po_number' => 'PO-MKT-2026-011',
                'date' => $currDate(2),
                'requested_delivery_date' => $today->addDays(2)->toDateString(),
                'attachment' => ['name' => 'PO-MKT-2026-011-mitra-kuliner.pdf'],
                'action' => 'validate',
                'items' => [
                    ['MAR-SPICY', '150', 'Kg', '54500'],
                    ['BONELESS-DADA', '120', 'Kg', '53000'],
                ],
            ],
            [
                'unit' => 'GSS',
                'customer' => 'CUST-GSS-EXT-01',
                'po_number' => 'PO-MKT-2026-009',
                'date' => $currDate(4),
                'requested_delivery_date' => $today->toDateString(),
                'attachment' => ['name' => 'PO-MKT-2026-009-mitra-kuliner.pdf'],
                'action' => 'convert_and_bill',
                'tax_no' => '010.008-26.CPOG009',
                'receipt_ratio' => '1.00',
                'items' => [
                    ['MAR-SPICY', '120', 'Kg', '54000'],
                    ['SBL', '200', 'Kg', '39500'],
                ],
            ],
            [
                'unit' => 'MMM',
                'customer' => 'CUST-MMM-EXT-01',
                'po_number' => 'PO-SPB-2026-014',
                'date' => $currDate(1),
                'requested_delivery_date' => $today->addDays(3)->toDateString(),
                'attachment' => ['name' => 'PO-SPB-2026-014-sentra-pangan.pdf'],
                'action' => 'receive_only',
                'items' => [
                    ['NUGGET-PRO', '140', 'Kg', '63000'],
                    ['SBL', '180', 'Kg', '40500'],
                ],
            ],
        ];

        foreach ($cpos as $entry) {
            $unit = $units[$entry['unit']];
            $customer = $customers[$entry['unit']][$entry['customer']];
            $actor = $admins[$entry['unit']]->id;

            if (DB::table('customer_purchase_orders')
                ->where('customer_id', $customer->id)
                ->where('po_number', $entry['po_number'])
                ->exists()) {
                continue;
            }

            $cpo = $service->receive($unit, $actor, [
                'customer_id' => $customer->id,
                'po_number' => $entry['po_number'],
                'date' => $entry['date'],
                'requested_delivery_date' => $entry['requested_delivery_date'],
                'attachment' => $entry['attachment'],
                'items' => array_map(fn (array $line): array => [
                    'item_id' => $items[$line[0]],
                    'qty' => $line[1],
                    'uom' => $line[2],
                    'unit_price' => $line[3],
                ], $entry['items']),
            ]);

            if ($entry['action'] === 'validate') {
                $service->transition($unit, $actor, $cpo->id, 'validate', null);
            } elseif ($entry['action'] === 'reject') {
                $service->transition($unit, $actor, $cpo->id, 'reject', $entry['reason']);
            } elseif ($entry['action'] === 'convert_and_bill') {
                $service->transition($unit, $actor, $cpo->id, 'validate', null);
                $so = $service->transition($unit, $actor, $cpo->id, 'convert', null);
                $shipDate = $so->date;
                $shipment = $sales->post($unit, $actor, 'ship', [
                    'date' => $shipDate,
                    'site' => 'MAIN',
                    'warehouse' => 'MAIN',
                ], $so->id);
                $invoice = $sales->post($unit, $actor, 'invoice', [
                    'date' => $shipDate,
                    'due_date' => CarbonImmutable::parse($shipDate)->addDays(14)->toDateString(),
                    'tax_invoice_number' => $entry['tax_no'],
                    'tax_invoice_date' => $shipDate,
                ], $shipment->id);
                $receiptAmount = $entry['receipt_ratio'] === '1.00'
                    ? (string) $invoice->total_amount
                    : bcmul((string) $invoice->total_amount, $entry['receipt_ratio'], 2);
                $sales->post($unit, $actor, 'receipt', [
                    'date' => $shipDate,
                    'amount' => $receiptAmount,
                ], $invoice->id);
            }
        }
    }

    private function seedRichStockTransfers(
        $units,
        $items,
        User $superuser,
        callable $currDate,
        callable $prevDate,
    ): void {
        $transfers = [
            [
                'reference' => 'fe300001-0000-4000-8000-000000000101',
                'from_unit' => 'BSSP',
                'to_unit' => 'BSSP',
                'from_site' => 'MAIN',
                'from_warehouse' => 'MAIN',
                'to_site' => 'KANDANG_A',
                'to_warehouse' => 'GUDANG_PAKAN',
                'sku' => 'FEED-BR1',
                'uom' => 'Sak',
                'qty' => '120.00',
                'date' => $currDate(5),
            ],
            [
                'reference' => 'fe300001-0000-4000-8000-000000000102',
                'from_unit' => 'BMU',
                'to_unit' => 'BMU',
                'from_site' => 'MAIN',
                'from_warehouse' => 'MAIN',
                'to_site' => 'COLD_STORAGE',
                'to_warehouse' => 'CHILLER_01',
                'sku' => 'SBB',
                'uom' => 'Kg',
                'qty' => '450.00',
                'date' => $currDate(4),
            ],
            [
                'reference' => 'fe300001-0000-4000-8000-000000000103',
                'from_unit' => 'BMU',
                'to_unit' => 'BMU',
                'from_site' => 'MAIN',
                'from_warehouse' => 'MAIN',
                'to_site' => 'COLD_STORAGE',
                'to_warehouse' => 'FREEZER_01',
                'sku' => 'MAR-SPICY',
                'uom' => 'Kg',
                'qty' => '320.00',
                'date' => $currDate(3),
            ],
            [
                'reference' => 'fe300001-0000-4000-8000-000000000104',
                'from_unit' => 'BMU',
                'to_unit' => 'BMU',
                'from_site' => 'MAIN',
                'from_warehouse' => 'MAIN',
                'to_site' => 'COLD_STORAGE',
                'to_warehouse' => 'FREEZER_01',
                'sku' => 'NUGGET-PRO',
                'uom' => 'Kg',
                'qty' => '250.00',
                'date' => $currDate(2),
            ],
            [
                'reference' => 'fe300001-0000-4000-8000-000000000105',
                'from_unit' => 'GSS',
                'to_unit' => 'BMU',
                'from_site' => 'MAIN',
                'from_warehouse' => 'MAIN',
                'to_site' => 'COLD_STORAGE',
                'to_warehouse' => 'CHILLER_01',
                'sku' => 'SBL',
                'uom' => 'Kg',
                'qty' => '300.00',
                'date' => $currDate(1),
            ],
            [
                'reference' => 'fe300001-0000-4000-8000-000000000106',
                'from_unit' => 'MMM',
                'to_unit' => 'MMM',
                'from_site' => 'MAIN',
                'from_warehouse' => 'MAIN',
                'to_site' => 'COLD_STORAGE',
                'to_warehouse' => 'PACKING_01',
                'sku' => 'PACK-VAC',
                'uom' => 'Box',
                'qty' => '120.00',
                'date' => $prevDate(20),
            ],
        ];

        foreach ($transfers as $transfer) {
            $sourceUnit = $units[$transfer['from_unit']];
            $destUnit = $units[$transfer['to_unit']];
            if (DB::table('stock_transfers')
                ->where('business_unit_id', $sourceUnit->id)
                ->where('reference', $transfer['reference'])
                ->exists()) {
                continue;
            }

            $itemId = $items[$transfer['sku']];
            $available = (float) DB::table('stock_movements')
                ->where([
                    'business_unit_id' => $sourceUnit->id,
                    'site' => $transfer['from_site'],
                    'warehouse' => $transfer['from_warehouse'],
                    'item_id' => $itemId,
                    'uom' => $transfer['uom'],
                ])
                ->sum('qty');

            if ($available < (float) $transfer['qty']) {
                throw new RuntimeException("Stok tidak cukup untuk transfer {$transfer['reference']} ({$transfer['sku']}: tersedia {$available}, butuh {$transfer['qty']}).");
            }

            DB::table('stock_transfers')->insert([
                'business_unit_id' => $sourceUnit->id,
                'destination_unit_id' => $destUnit->id,
                'from_site' => $transfer['from_site'],
                'from_warehouse' => $transfer['from_warehouse'],
                'to_site' => $transfer['to_site'],
                'to_warehouse' => $transfer['to_warehouse'],
                'item_id' => $itemId,
                'uom' => $transfer['uom'],
                'qty' => $transfer['qty'],
                'reference' => $transfer['reference'],
                'date' => $transfer['date'],
                'created_by' => $superuser->id,
            ]);
        }
    }
}
