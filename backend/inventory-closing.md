# POC stok dan closing

Semua endpoint memakai sesi ERP, prefix /api/v1 dan header X-Business-Unit-Id. POST memakai CSRF seperti form PO. Lokasi adalah pasangan kode site dan warehouse (1–32 karakter A–Z, 0–9, garis bawah atau tanda hubung) dalam PT. MAIN/MAIN menjadi lokasi awal dokumen lama dan default bila lokasi tidak dikirim.

| Metode | Path | Hasil |
| --- | --- | --- |
| GET | /inventory/balances | Saldo per site, warehouse, item_id dan uom |
| GET | /inventory/movements | Perubahan bertanda dengan tanggal, jenis, ID dokumen dan baris |
| POST | /inventory/transfers | Transfer langsung. ID pada 201, atau 200 saat permintaan identik diulang |
| GET | /closing/report?period=2026-12 | Pasangan debit/kredit per faktur dan pembayaran AR/AP, total per jenis pada bulan tersebut |

Daftar memakai page mulai dari 1, maksimal 100 baris per halaman. Saldo dan jurnal dihitung dari dokumen tersimpan. Receipt PO menerima site dan warehouse opsional, begitu pula shipment SO. Retur penuh kembali ke lokasi shipment. Kuantitas satuan berbeda dilaporkan terpisah. Transfer memerlukan saldo cukup. Pengiriman SO tetap mengikuti aturan lama dan dapat menghasilkan saldo negatif bila saldo awal belum dicatat.

Contoh body transfer (ganti ID dengan data lokal dan buat UUID baru untuk setiap transaksi baru):

~~~json
{"reference":"ec609249-c061-4ab8-88c3-b0afe6aac46d","from_site":"MAIN","from_warehouse":"MAIN","to_site":"FARM02","to_warehouse":"WH01","destination_unit_id":2,"item_id":3,"uom":"Kg","qty":"1.50"}
~~~

Admin unit dapat transfer dalam PT sendiri. Transfer lintas PT memerlukan akun dengan akses penuh. Transfer ini mencatat perpindahan fisik langsung, tanpa dokumen penjualan atau eliminasi intercompany.

Demo lokal setelah migrasi dan DemoSeeder: jalankan php artisan db:seed --class=InventoryDemoSeeder. Seeder menyertakan dokumen demo P2P/O2C dan satu transfer ke DEMO/WH01.

Laporan closing menunjukkan aktivitas periode pada nilai bruto dokumen. Pemetaan SALES_GROSS dan PURCHASES_GROSS bersifat sementara. Saldo awal akuntansi, pajak terpisah, HPP, rekonsiliasi bank, posting GL permanen dan penguncian periode berada di luar POC.
