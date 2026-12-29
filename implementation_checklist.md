# Implementation Checklist — Bangkit One (B-ONE)

Ringkasan status implementasi **Fase 1 + Phase 1.5 (Pre-Go-Live Polish)** berdasarkan [architecture_project_plan.md](architecture_project_plan.md), [database_schema_erd_b_one.md](database_schema_erd_b_one.md), dan [phase_1_5_polish_pre_go_live_plan_b_one.md](phase_1_5_polish_pre_go_live_plan_b_one.md).

---

## 1. Core Foundation Layer

- [x] **Single-Database Multi-Tenancy (`business_units`):** 4 entitas PT dalam 1 database dengan isolasi `business_unit_id` pada seluruh tabel transaksi (`BSSP`, `GSS`, `MMM`, `BMU`).
- [x] **Profil Legal PT:** Kolom `npwp`, `address`, `logo_path`, `bank_info`, `po_number_format`, `seq_reset_period`, dan `po_approval_steps`.
- [x] **Document Numbering Engine (`document_sequences`):** Format penomoran PO unik per PT, composite unique key `(business_unit_id, po_number)`, `DB::transaction()` + `lockForUpdate()`, reset `MONTHLY` & `YEARLY`.
- [x] **Auth & Cross-Unit RBAC:** `ADMIN_UNIT`, `APPROVER` (scoped ke PT masing-masing), serta `OWNER`, `FINANCE_HOLDING`, `ADMIN`, `SUPERADMIN` (lintas PT).
- [x] **Audit Trail (`audit_logs`):** Mencatat `CREATED`, `REVISED`, `SUBMITTED`, `APPROVAL_RECORDED`, `APPROVED`, `REJECTED`, `CANCELLED`, `PARTIAL_RECEIVED`, `RECEIVED`, dan `ADVANCE_PAYMENT` + tampil di tab **Audit trail** detail PO.
- [x] **Timezone & Presisi Finansial:** `Asia/Jakarta`, format ISO-8601 (`YYYY-MM-DD`), kolom uang `DECIMAL(15, 2)` dengan `bcmath` & `BigInt`.

---

## 2. Shared Master Data & User Management (Phase 1.5 Batch 1)

- [x] **CRUD Vendors:** Tambah/edit/nonaktifkan vendor eksternal, lengkapi NPWP, alamat, kontak, rekening bank. Vendor internal (`is_internal = true`) diproteksi dari nonaktif/ubah link PT oleh Admin Unit.
- [x] **CRUD Items & UoM:** Tambah/edit SKU, kategori poultry (`FEED`, `DOC`, `OVK`, `LIVE_BIRD`, `SBB_SBL`, `PACKAGING`, `LOGISTICS`, `OTHER`), dan `default_uom` (`Sak`, `Kg`, `Box`, `Ekor`, `Pcs`, `Trip`).
- [x] **CRUD Payment Terms (TOP):** Kelola daftar tempo (`days` & deskripsi) langsung dari web.
- [x] **Profil Business Unit:** Edit nama legal, alamat kop surat, NPWP, info rekening, upload logo PT (disimpan privat & diserve lewat `/api/v1/business-units/{id}/logo`), dan jumlah `po_approval_steps`.
- [x] **User Management:** Tambah user baru, assign `role` & `business_unit_id`, toggle `is_active`, reset password, dengan proteksi agar admin tidak dapat menonaktifkan atau mencabut akses dirinya sendiri.

---

## 3. Core Module Fase 1 & UX Operasional (P2P + Phase 1.5 Batch 1–3)

- [x] **Purchase Request (PR — Opsional):** Buat draf, lihat detail item/SKU, submit/approve/reject, dan konversi PR `APPROVED` ke PO dengan auto-fill item.
- [x] **Purchase Order (Eksternal & Intercompany):**
  - [x] Form PO dinamis (`useFieldArray`) dengan live subtotal/tax/total dan shadcn `Calendar` DatePicker.
  - [x] Validasi intercompany (hanya `BMU` ke `BSSP`/`GSS`/`MMM`), approval berjenjang dengan aktor berbeda.
  - [x] Pencarian PO, filter status, dan **Export CSV** (UTF-8 BOM Excel-ready).
  - [x] **Duplicate / Repeat Order PO:** Salin vendor, TOP, dan seluruh baris item ke draf PO baru dalam 1 klik.
  - [x] **Alasan Reject Wajib & Alur Revisi PO:** Input `rejection_reason` wajib saat reject (tampil di alert detail PO) + aksi **Revise PO / Save & resubmit** (`PUT /api/v1/purchase-orders/{id}`).
  - [x] **Print PO / Save as PDF:** Kop surat dinamis per PT (logo dokumen / logo kustom PT, alamat, NPWP), subtotal/pajak/total, dan blok tanda tangan.
  - [x] **Mobile Approval Bar:** Sticky bottom bar thumb-friendly (`Approve PO` & `Reject`) di layar smartphone.
- [x] **Intercompany Inbox:** Read-only di akun `BSSP`, `GSS`, dan `MMM` secara real-time saat PO dari `BMU` disetujui.
- [x] **Goods Receipt (GR) Sederhana:** Partial/full receipt + nomor surat jalan + sisa qty per baris (*lightweight 3-way matching*, tanpa potong stok).
- [x] **Vendor Invoice & Payment Tracking (Termasuk Pengecualian DP / Cash):**
  - [x] Auto-hitung `due_date`, lampiran invoice & bukti transfer privat, progress bar pelunasan.
  - [x] **Pengecualian DP / Cash Before Delivery:** TOP `0 hari` (`Cash`/`COD`) atau opsi **Advance Payment / DP** diizinkan sebelum PO `RECEIVED`, lengkap dengan badge `Advance / DP` dan catatan `ADVANCE_PAYMENT` di `audit_logs`.

---

## 4. Executive Monitoring, Notifikasi & Cut-Off (Phase 1.5 Batch 1–3)

- [x] **Owner Dashboard (AP Aging & Cash Flow):**
  - [x] 4 bucket jatuh tempo + pemisah **Real Cash Out** vs **Intercompany** + filter PT + klik baris langsung drill-down ke PO.
  - [x] **Widget "Awaiting Your Approval":** Daftar PO `PENDING_APPROVAL` lintas 4 PT (Owner/Admin) atau per PT (Approver) dengan tombol *Review* & *Quick Approve*.
  - [x] **Grafik Ringkas (shadcn/ui Chart):** *Approved PO Spend by PT* (bulan berjalan, External vs Intercompany) dan *Top 5 External Vendors*.
  - [x] **Export CSV (AP Aging)** sesuai filter aktif & tombol **Copy WA** untuk menyalin ringkasan Overdue + Due ≤ 7 hari Real Cash Out siap paste ke WhatsApp.
- [x] **In-App Notification Bell:** Lonceng di navbar (`Popover` + badge unread) untuk event PO masuk antrean approval, PO disetujui/ditolak, dan Intercompany PO baru masuk inbox PT Principal (klik langsung menuju dokumen + *Mark all read*).
- [x] **Legacy PO Archive & Import CSV:** Tabel terisolasi `legacy_purchase_orders`, search read-only, **Download Template CSV**, dan **Import CSV** (transaksional, auto-skip duplikat).
- [x] **Public Lead Intake API & Leads Inbox:** Endpoint publik `POST /api/v1/leads` + halaman **Leads Inbox** di ERP. *(Website Company Profile publik sengaja dipisah di luar aplikasi ERP internal).*

---

## 5. Hard Boundaries (Fase 2+ — Standby, Belum Dibangun)

- [ ] **Order to Cash (O2C):** Modul `sales_orders` & konversi otomatis Intercompany Inbox menjadi Sales Order.
- [ ] **Inventory / Gudang:** Mutasi stok otomatis dari Goods Receipt dan Delivery Order per `business_unit_id`.
- [ ] **Finance / Accounting:** Mapping Chart of Accounts (COA) dan jurnal akuntansi otomatis.

---

## 6. Verifikasi & Kesiapan Go-Live

- [x] **Backend Tests (`php artisan test`):** 14 tests, 164 assertions passed (Core P2P, Multi-Entity, Seeder 4 PT, Master Data/Users RBAC, Reject/Revise, DP/Cash Exception, Exports, Charts, Notifications, Legacy CSV Import).
- [x] **Backend Style (`./vendor/bin/pint --test`):** Passed.
- [x] **Frontend Checks (`npm run lint`, `npx tsc --noEmit`, `npm run build`):** Zero errors.
- [x] **UI/UX shadcn/ui:** Full shadcn components (`Sidebar`, `Breadcrumb`, `Avatar`, `Calendar` DatePicker, `Chart`, `Skeleton`, `Spinner`, `Sonner` toast, `Switch`, `Checkbox`, `AlertDialog`, `InputGroup`, `Progress`, `Empty`, `Pagination`, `Popover`, `Tooltip`) + modal **How to use** di tiap halaman.
