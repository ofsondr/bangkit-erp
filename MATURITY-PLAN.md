# Rencana & Serah Terima Maturity Bangkit ERP

Branch: `maturity/erp-hardening` (berbasis `main` `8f0badc`, **hold local — belum merge ke `main` dan belum deploy**).
Seluruh pengujian berjalan terisolasi di SQLite `:memory:` tanpa menyentuh database lokal, akun login, maupun seeder existing.

## Ringkasan Loophole yang Sudah Ditutup

| Area Maturity | Perbaikan Utama | Verifikasi |
| --- | --- | --- |
| Stok negatif & reservasi per PT/site/gudang/item/UoM | Tabel & API `stock_reservations` (`POST/GET /inventory/reservations`, `release`, `fulfill`), `InventoryGuard` dengan `lockForUpdate` per PT, proteksi `available_qty = balance - reserved_qty` di pengiriman SO, transfer stok, dan pengurangan stok, serta konsumsi reservasi otomatis saat pengiriman SO terkait. | `StockReservationTest`, `ProcureToPayTest` |
| Approval saldo awal & penyesuaian stok | Workflow maker-checker pada `stock_adjustments` (`PENDING_APPROVAL` → `APPROVED`/`REJECTED`) lewat `POST /inventory/adjustments/{id}/transition`; view `stock_movements` hanya menghitung status `APPROVED`; pembuat tidak dapat menyetujui pengajuannya sendiri; UI filter status & tombol Setujui/Tolak untuk Approver/Holding. | `StockAdjustmentTest` |
| Three-way matching P2P per baris | `Procurement::invoice()` mencocokkan nilai tagihan kumulatif terhadap kuantitas & nilai diterima (`goods_receipt_items`) serta harga PO yang disetujui per baris; pemisahan eksplisit `is_advance` (DP) / Cash-COD; detail PO menampilkan `received_gross`, `billed_gross`, dan `remaining_billable_gross`. | `ThreeWayMatchingTest`, `ProcureToPayTest`, `Phase15Test` |
| O2C parsial, retur parsial & Credit Note | Tabel `shipment_items`, `sales_return_items`, dan `sales_credit_notes`; multiple shipment parsial per SO; multiple retur parsial per shipment (tolak melebihi qty terkirim); penerbitan otomatis Credit Note (`CN-...`) untuk retur pasca-invoice yang mengoreksi `sales_invoices.credit_note_amount`, AR Aging, Monthly Closing (`AR_CREDIT_NOTE`), dan PPN Keluaran; dukungan PDF Credit Note. | `O2cPartialReturnCreditNoteTest` |
| Period lock, closing & PPN | Tabel `closed_periods` & `PeriodClosing::assertOpen()` terpasang di semua jalur posting P2P, O2C, Inventory, dan tanggal Faktur Pajak (`tax_invoice_date`); endpoint `POST /closing/periods` khusus Owner/Superadmin/Admin untuk bulan yang sudah berakhir + tombol & badge di `ClosingPage`. | `PeriodLockAndAuditIdempotencyTest`, `InventoryClosingTest` |
| Hak akses Role × PT × Aksi | Audit dan pengetatan seluruh batas peran (`OWNER`, `SUPERADMIN`, `ADMIN`, `FINANCE_HOLDING`, `ADMIN_UNIT`, `APPROVER`) lintas PT dan lintas aksi termasuk PDF `sales-orders` dan `sales-credit-notes`. | `RbacMatrixTest`, `DocumentPdfTest` |
| Jasa tidak membentuk stok | Penolakan item `SERVICE` pada adjustment, transfer, dan reservasi stok; snapshot `affects_inventory` pada `goods_receipt_items`, `shipment_items`, dan `sales_return_items`. | `StockAdjustmentTest`, `StockReservationTest`, `ProcureToPayTest`, `ThreeWayMatchingTest` |
| Validasi manusia Customer PO | Konversi ke Sales Order hanya diizinkan dari status `VALIDASI` (menolak `DITERIMA` dengan 409), mengecek stok tersedia bebas reservasi, mencatat `customer_po_events` + `audit_logs`, dan menampilkannya di detail Customer PO. | `CustomerPurchaseOrderTest` |
| Analitik tidak mencampur UoM | Valuasi stok Owner Dashboard mengikuti harga PT & UoM yang sama; ringkasan penyesuaian dipisah per UoM (`by_uom`); analitik inventaris mengunci grafik volume pada satu `active_uom`. | `OwnerDashboardTest`, `StockAdjustmentTest`, `InventoryClosingTest` |
| PDF nyata multipage & concurrent | CSS multipage (`thead` berulang, `break-inside: avoid`, nomor halaman), isolasi folder temp PDF + auto-deteksi Chromium/Chrome lintas Linux & Windows, uji Chromium nyata 100 baris multipage dan 3 render paralel bersamaan. | `DocumentPdfTest` (`RUN_REAL_PDF_TEST=1`) |
| Audit, idempotensi & error jelas | Middleware `Idempotency-Key` global (`idempotency_keys` replay + 409 conflict), `audit_logs` menyeluruh + endpoint `GET /api/v1/audit-logs`, transaksi atomik `DB::transaction(..., 3)` dengan row lock, dan pesan error Bahasa Indonesia yang konsisten. | `PeriodLockAndAuditIdempotencyTest` |

## Bukti Verifikasi Terakhir (Terisolasi)

- **Laravel Pint**: lulus (`--test` bersih)
- **PHPUnit (termasuk Chromium PDF nyata `RUN_REAL_PDF_TEST=1`)**: **47/47 lulus, 987 assertions, 0 gagal, 0 dilewati**
- **Frontend (`tsc -b && vite build`)**: lulus tanpa error
- **Database, login, & seed existing**: tidak tersentuh (verifikasi `git status` repo asli bersih dan 0 diff pada `database/seeders/` maupun `SessionController.php`)
- **Deployment**: ditahan lokal di branch `maturity/erp-hardening` (`main` tidak disentuh).

## Uji reservasi serentak, 1 Januari 2027

MySQL 8.4.13 / InnoDB, REPEATABLE READ, instance lokal terpisah. Migrasi awal berhenti dengan error 1553 ketika indeks unik pengiriman masih menopang foreign key. Setelah indeks pengganti dibuat lebih dulu pada pengiriman dan retur, migrasi selesai.

Dua proses PHP dengan pengguna BMU berbeda meminta masing-masing 10 Kg SBB di MAIN/MAIN melalui endpoint reservasi. Saldo awal 10 Kg. Dua sesi tercatat bersamaan di performance_schema.data_lock_waits sebelum pengunci dilepas. Hasil HTTP 201 dan 422 (stok tersedia 0 Kg). Pemeriksaan database menemukan satu reservasi ACTIVE 10 Kg, satu audit RESERVED untuk pengguna pemenang, saldo fisik 10 Kg dan stok bebas 0 Kg. Uji ini mencakup persaingan antarreservasi pada satu lokasi. Penerimaan pengguna dan kesetaraan konfigurasi produksi masih perlu dikonfirmasi.
