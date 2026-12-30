<?php

namespace Database\Seeders;

use App\Services\ItemClassification;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

class DemoSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing') || DB::table('business_units')->exists()) {
            throw new RuntimeException('DemoSeeder memerlukan database lokal yang belum memiliki Business Unit.');
        }

        DB::transaction(function (): void {
            $now = now();
            $hash = Hash::make('superadmin');
            $units = [
                'BSSP' => [
                    'name' => 'PT Bangkit Setia Sentosa Primatama',
                    'type' => 'FARM',
                    'npwp' => '01.842.310.4-403.000',
                    'address' => "Jl. Raya Cileungsi - Jonggol Km. 14, Kab. Bogor\nJawa Barat 16820",
                    'bank_info' => ['bank' => 'Bank BCA', 'account_no' => '5480-2190-44', 'account_name' => 'PT Bangkit Setia Sentosa Primatama'],
                    'format' => '{seq}/PO-BSSP/{roman_month}/{year}',
                    'period' => 'MONTHLY',
                ],
                'GSS' => [
                    'name' => 'PT Gemilang Setia Sejahtera',
                    'type' => 'RPA',
                    'npwp' => '02.519.740.2-415.000',
                    'address' => "Kawasan Industri Cikupa Mas Blok C No. 18, Kab. Tangerang\nBanten 15710",
                    'bank_info' => ['bank' => 'Bank Mandiri', 'account_no' => '155-00-0948210-3', 'account_name' => 'PT Gemilang Setia Sejahtera'],
                    'format' => 'GSS/PO/{year}/{seq}',
                    'period' => 'YEARLY',
                ],
                'MMM' => [
                    'name' => 'PT Mustika Mitra Mandiri',
                    'type' => 'RPA',
                    'npwp' => '03.114.628.9-432.000',
                    'address' => "Jl. Raya Narogong Km. 11, Bantargebang, Kota Bekasi\nJawa Barat 17151",
                    'bank_info' => ['bank' => 'Bank BNI', 'account_no' => '0842-9910-57', 'account_name' => 'PT Mustika Mitra Mandiri'],
                    'format' => '{year}{month}-MMM-{seq}',
                    'period' => 'MONTHLY',
                ],
                'BMU' => [
                    'name' => 'PT Bangkit Mitra Unggas',
                    'type' => 'DISTRIBUTION',
                    'npwp' => '01.995.482.7-411.000',
                    'address' => "Pergudangan Sentra Cold Chain Blok B2 No. 7, Kosambi, Kab. Tangerang\nBanten 15211",
                    'bank_info' => ['bank' => 'Bank BCA', 'account_no' => '6040-8821-19', 'account_name' => 'PT Bangkit Mitra Unggas'],
                    'format' => 'BMU/DIST/{year}/{month}/{seq}',
                    'period' => 'MONTHLY',
                ],
            ];

            foreach ($units as $code => $unit) {
                $id = DB::table('business_units')->insertGetId([
                    'code' => $code,
                    'name' => $unit['name'],
                    'type' => $unit['type'],
                    'npwp' => $unit['npwp'],
                    'is_pkp' => true,
                    'default_tax_code' => $unit['type'] === 'FARM' ? 'EXEMPT' : 'STANDARD',
                    'address' => $unit['address'],
                    'bank_info' => json_encode($unit['bank_info'], JSON_THROW_ON_ERROR),
                    'po_number_format' => $unit['format'],
                    'seq_reset_period' => $unit['period'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                DB::table('users')->insert([
                    [
                        'name' => 'Admin '.$code,
                        'email' => strtolower($code).'@bangkit.example',
                        'role' => 'ADMIN_UNIT',
                        'business_unit_id' => $id,
                        'password' => $hash,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ],
                    [
                        'name' => 'Manager '.$code,
                        'email' => 'approver.'.strtolower($code).'@bangkit.example',
                        'role' => 'APPROVER',
                        'business_unit_id' => $id,
                        'password' => $hash,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ],
                ]);

                if ($unit['type'] !== 'DISTRIBUTION') {
                    DB::table('vendors')->insert([
                        'code' => 'INT-'.$code,
                        'name' => $unit['name'],
                        'npwp' => $unit['npwp'],
                        'is_pkp' => true,
                        'default_tax_code' => $unit['type'] === 'FARM' ? 'EXEMPT' : 'STANDARD',
                        'address' => $unit['address'],
                        'is_internal' => true,
                        'linked_business_unit_id' => $id,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }

            DB::table('users')->insert([
                [
                    'name' => 'Superuser',
                    'email' => 'superuser@bangkit.example',
                    'role' => 'SUPERADMIN',
                    'business_unit_id' => null,
                    'password' => $hash,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                [
                    'name' => 'Owner Holding',
                    'email' => 'owner@bangkit.example',
                    'role' => 'OWNER',
                    'business_unit_id' => null,
                    'password' => $hash,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                [
                    'name' => 'Finance Holding',
                    'email' => 'finance@bangkit.example',
                    'role' => 'FINANCE_HOLDING',
                    'business_unit_id' => null,
                    'password' => $hash,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
            ]);

            foreach ([
                [
                    'code' => 'EXT-PAKAN',
                    'name' => 'PT Sumber Pakan Nusantara',
                    'npwp' => '01.334.918.2-416.000',
                    'is_pkp' => true,
                    'default_tax_code' => 'EXEMPT',
                    'address' => 'Jl. Raya Serang Km. 24, Balaraja, Kab. Tangerang',
                    'phone' => '021-5951420',
                ],
                [
                    'code' => 'EXT-DOC',
                    'name' => 'PT Agro Bibit Sejahtera',
                    'npwp' => '02.712.405.6-409.000',
                    'is_pkp' => true,
                    'default_tax_code' => 'EXEMPT',
                    'address' => 'Jl. Raya Puncak Km. 68, Ciawi, Kab. Bogor',
                    'phone' => '0251-8241190',
                ],
                [
                    'code' => 'EXT-OVK',
                    'name' => 'PT Medika Ternak Mandiri',
                    'npwp' => '01.662.104.8-431.000',
                    'is_pkp' => true,
                    'default_tax_code' => 'STANDARD',
                    'address' => 'Kawasan Industri Jababeka II Blok E5, Cikarang, Kab. Bekasi',
                    'phone' => '021-8934218',
                ],
                [
                    'code' => 'EXT-PACK',
                    'name' => 'PT Kemas Dingin Perkasa',
                    'npwp' => '02.418.902.1-415.000',
                    'is_pkp' => true,
                    'default_tax_code' => 'STANDARD',
                    'address' => 'Jl. Industri Raya III Blok AD No. 9, Jatake, Kota Tangerang',
                    'phone' => '021-5903811',
                ],
                [
                    'code' => 'EXT-COLD',
                    'name' => 'CV Logistik Rantai Dingin',
                    'npwp' => '03.208.554.3-044.000',
                    'is_pkp' => false,
                    'default_tax_code' => 'STANDARD',
                    'address' => 'Jl. Cakung Cilincing Km. 4, Jakarta Utara',
                    'phone' => '021-4483920',
                ],
            ] as $vendor) {
                DB::table('vendors')->insert([...$vendor, 'created_at' => $now, 'updated_at' => $now]);
            }

            foreach ([
                ['FEED-BR1', 'Pakan Broiler Starter BR-1 (50 kg)', 'FEED', ItemClassification::RAW_MATERIAL, true, 'Sak'],
                ['FEED-BR2', 'Pakan Broiler Finisher BR-2 (50 kg)', 'FEED', ItemClassification::RAW_MATERIAL, true, 'Sak'],
                ['DOC-FS', 'DOC Broiler Final Stock Grade A (100 ekor)', 'DOC', ItemClassification::RAW_MATERIAL, true, 'Box'],
                ['OVK-NDIB', 'Vaksin ND-IB & Multivitamin Broiler', 'OVK', ItemClassification::RAW_MATERIAL, true, 'Pcs'],
                ['LIVE-BIRD', 'Ayam Hidup (Live Bird 1.4-1.6 kg)', 'LIVE_BIRD', ItemClassification::SALES_GOODS, true, 'Ekor'],
                ['SBB', 'Karkas SBB (Sudah Bersih Bulu)', 'SBB_SBL', ItemClassification::SALES_GOODS, true, 'Kg'],
                ['SBL', 'Karkas SBL (Sudah Bersih Lengkap)', 'SBB_SBL', ItemClassification::SALES_GOODS, true, 'Kg'],
                ['PACK-VAC', 'Plastik Vacuum & Karton Cold Storage', 'PACKAGING', ItemClassification::RAW_MATERIAL, true, 'Box'],
                ['LOG-COLD', 'Jasa Angkutan Truk Berpendingin Jabodetabek', 'LOGISTICS', ItemClassification::SERVICE, true, 'Trip'],
            ] as [$sku, $name, $category, $itemType, $isPurchasable, $uom]) {
                DB::table('items')->insert([
                    'sku' => $sku,
                    'name' => $name,
                    'category' => $category,
                    'item_type' => $itemType,
                    'is_sellable' => ItemClassification::isSellableType($itemType),
                    'is_purchasable' => $isPurchasable,
                    'tax_code' => in_array($category, ['FEED', 'DOC', 'LIVE_BIRD', 'SBB_SBL'], true) ? 'EXEMPT' : 'STANDARD',
                    'default_uom' => $uom,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            foreach ([
                ['Cash', 0, 'Pembayaran tunai saat transaksi'],
                ['COD', 0, 'Bayar saat barang diterima di lokasi'],
                ['Net 7', 7, 'Jatuh tempo 7 hari sejak tanggal faktur'],
                ['Net 14', 14, 'Jatuh tempo 14 hari sejak tanggal faktur'],
                ['Net 30', 30, 'Jatuh tempo 30 hari sejak tanggal faktur'],
                ['Tempo Panen', 35, 'Jatuh tempo 35 hari mengikuti siklus panen kandang'],
            ] as [$name, $days, $description]) {
                DB::table('payment_terms')->insert([
                    'name' => $name,
                    'days' => $days,
                    'description' => $description,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        });
    }
}
