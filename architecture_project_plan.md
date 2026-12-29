# Architecture & Implementation Plan: Custom ERP (Multi-Entity Poultry Group)

## 1. Ringkasan Proyek & Konteks Bisnis
Proyek ini bertujuan membangun **Sistem Operasional Terintegrasi (Lean Custom ERP)** untuk grup bisnis *poultry* yang terdiri dari 4 entitas PT terpisah dalam **satu database terpusat** (*Single-Database Multi-Tenancy*), dilengkapi dengan **Company Profile** untuk kebutuhan komersial.

### Struktur Entitas (Hub-and-Spoke)
* **PT A, PT B, PT C (Pabrik / Hulu):** Berperan sebagai unit produksi—kombinasi **Farm/Kandang** (penghasil *Live Bird*) dan **RPA / Processing** (pengolah produk potongan seperti *SBB* & *SBL*).
* **PT D (Distribusi / Hilir):** Pintu komersial utama yang mengambil barang jadi dari PT A/B/C untuk didistribusikan ke *Customer* (restoran, pasar, katering, supermarket).

### Fokus Fase 1 & Demo POC
1. **Procure to Pay (P2P) Multi-PT:** Menertibkan PO eksternal (pakan, DOC, OVK, kemasan, logistik) maupun PO *intercompany* (PT D ke PT A/B/C), serta memantau jadwal jatuh tempo (*due date*) pembayaran vendor.
2. **Company Profile (Branding Group):** Wajah komersial grup (PT D sebagai ujung tombak, PT A/B/C sebagai fasilitas produksi) untuk pemasaran *Live Bird*, SBB, dan SBL, lengkap dengan integrasi *Lead Intake* ke ERP.

---

## 2. Peta Arsitektur Layer (High-Level)

Pendekatan arsitektur menggunakan **Modular Monolith** secara domain dengan pemisahan *repository* Backend (API) dan Frontend (SPA) agar rapi dan siap dikembangkan ke Fase 2+ tanpa *refactor* besar.

```text
+-----------------------------------------------------------------------+
|                       PRESENTATION / ACCESS LAYER                     |
|  [ Web ERP Internal (Per PT & Owner) ]    [ Company Profile (Public) ]|
+-----------------------------------+-----------------------------------+
                                    | (REST API)
+-----------------------------------v-----------------------------------+
|                   DOMAIN MODULES (FASE 1 / POC CORE)                  |
|                                                                       |
|  +-----------------------+  +-----------------------+  +-----------+  |
|  |   PROCURE TO PAY      |  |  EXECUTIVE MONITORING |  |  PUBLIC & |  |
|  |  - Purchase Request   |  |  - AP Aging / Due Date|  |   LEGACY  |  |
|  |  - PO (Ext & Interco) |  |  - Cash Out vs Interco|  | - Compro  |  |
|  |  - Goods Receipt      |  |  - Cross-PT Filter    |  | - Lead API|  |
|  |  - Invoice & Payment  |  |                       |  | - PO Arsip|  |
|  +-----------+-----------+  +-----------+-----------+  +-----+-----+  |
|              |                          |                    |        |
+--------------+--------------------------+--------------------+--------+
|                        SHARED MASTER DATA LAYER                       |
|  [ Vendors (Ext + Internal PT) ]  [ Items & UoM ]  [ TOP / Terms ]    |
+-----------------------------------+-----------------------------------+
                                    |
+-----------------------------------v-----------------------------------+
|                       CORE FOUNDATION LAYER                           |
|  [ Multi-Entity Scope ] [ Doc Numbering Engine ] [ RBAC ] [ Audit ]   |
+-----------------------------------------------------------------------+
|                  FUTURE PLUG-INS (FASE 2+ - STANDBY)                  |
|   [ Order to Cash ]   [ Inventory / Gudang ]   [ Finance / Jurnal ]   |
+-----------------------------------------------------------------------+
```

---

## 3. Rincian Modul & Tanggung Jawab

### A. Core Foundation Layer (Wajib Beres di Awal)
* **Multi-Entity (`business_units`):** Menyimpan profil legal masing-masing PT (PT A, B, C, D), tipe unit (`FARM`, `RPA`, `DISTRIBUTION`), NPWP, alamat, kop surat/logo, dan rekening bank. Semua transaksi wajib memiliki `business_unit_id`.
* **Document Numbering Engine (`document_sequences`):** Mempertahankan format penomoran PO asli tiap PT demi kelancaran *change management*. Menggunakan *composite unique key* `(business_unit_id, po_number)` dan *database row locking* (`lockForUpdate`) saat generate nomor agar tidak terjadi duplikasi.
* **Auth & Cross-Unit RBAC:**
  * *Admin Unit (PT A/B/C/D):* Data otomatis terfilter (*scoped*) hanya untuk PT masing-masing.
  * *Holding / Owner / Finance Pusat:* Akses *cross-unit* untuk memantau gabungan seluruh PT sekaligus atau melakukan filter per PT.
* **Audit Trail:** Mencatat riwayat pembuatan, perubahan, *approval*, dan pembatalan PO.

### B. Shared Master Data Layer
* **Vendor Registry (Support Intercompany):** Satu tabel `vendors` untuk seluruh supplier eksternal, ditambah flag `is_internal` (boolean) dan `linked_business_unit_id`. PT A, B, dan C juga terdaftar sebagai vendor internal agar PT D bisa menerbitkan PO *intercompany* kepada mereka.
* **Item Catalog & Multi-UoM:** Mendukung satuan operasional *poultry* (misal: `Sak`/`Kg` untuk pakan, `Box`/`Ekor` untuk DOC, `Kg`/`Ekor` untuk *Live Bird*, SBB, dan SBL).
* **Payment Terms (TOP):** Master aturan tempo pembayaran (`Cash`, `COD`, `Net 7`, `Net 14`, `Net 30`, `Tempo Panen`) untuk kalkulasi otomatis tanggal jatuh tempo (*due date*).

### C. Core Module Fase 1: Procure to Pay (P2P)
1. **Purchase Request (PR):** Permintaan pembelian dari operasional/kandang/RPA *(opsional untuk alur urgent di POC)*.
2. **Purchase Order (PO):** Pembuatan PO resmi, *approval* berjenjang, dan cetak PDF dengan kop surat + format nomor sesuai PT pembuat. Mendukung jalur **PO Eksternal** dan **PO Intercompany**.
3. **Intercompany Inbox:** Tampilan *read-only* di akun PT A/B/C untuk melihat PO masuk yang baru diterbitkan oleh PT D secara *real-time*.
4. **Goods Receipt (GR) Sederhana:** Konfirmasi penerimaan barang (lengkap/parsial) beserta tanggal terima & nomor surat jalan vendor sebagai syarat validasi sebelum bayar (*lightweight 3-way matching*). Belum memotong/menambah stok gudang otomatis.
5. **Vendor Invoice & Due Date:** Pencatatan nomor faktur vendor, nominal tagihan, dan tanggal invoice untuk men-generate `due_date` otomatis berdasarkan TOP.
6. **Payment Tracking:** Pencatatan status pembayaran (`Unpaid`, `Partial`, `Paid`), tanggal transfer, dan lampiran bukti bayar.

### D. Executive Monitoring & Supporting Modules
* **Owner Dashboard (AP Aging & Cash Flow):**
  * Pengelompokan tagihan: *Overdue*, Jatuh Tempo Minggu Ini, 7–14 Hari, dan >14 Hari.
  * **Pemisah Arus Kas:** Filter/kartu terpisah antara **Hutang Vendor Luar (Real Cash Out)** dan **Hutang Intercompany (Internal Grup)**.
* **Legacy PO Archive (Terpisah):** Menu *read-only* hasil *import* Excel/Macro lama untuk kebutuhan pencarian histori. Tidak direlasikan ke tabel transaksi aktif agar database baru tetap bersih.
* **Company Profile & Lead Intake:** Website publik dengan identitas *Group/Holding* yang menampilkan produk utama (*Live Bird*, SBB, SBL) dan form *inquiry* yang terhubung ke API ERP (tabel `leads`).

---

## 4. Strategi Migrasi Data Legacy (Cut-Off)
Agar database baru tidak tercemar format data Excel/Macro lama:
1. **PO Closed / Lunas:** Tidak diinput ke tabel transaksi aktif; cukup masuk ke modul **Arsip PO Legacy (Read-Only)** jika dibutuhkan untuk pencarian.
2. **PO Open / Belum Lunas:** Diinput ke sistem baru pada tanggal *cut-off* agar *dashboard due date* langsung akurat.
3. **Kolom Referensi Lama:** Menyediakan kolom opsional `legacy_po_ref` pada tabel PO baru khusus untuk menampung nomor PO lama dari Macro tanpa merusak urutan penomoran baru.

---

## 5. Batasan & Skenario Demo POC
Agar eksekusi POC cepat dan langsung terasa dampaknya di depan *Business Owner*:
* **Batasan POC:** Fokus pada alur `Buat PO -> Approval -> Input Invoice & Due Date -> Monitoring Dashboard`. Tidak memasukkan kalkulasi stok gudang, surat jalan parsial kompleks, maupun jurnal akuntansi.
* **Skenario Demo 1 (PO Eksternal):** Login sebagai Admin **PT A (Farm)** $\rightarrow$ buat PO *500 sak Pakan Broiler* ke Vendor Luar (TOP 30 hari) $\rightarrow$ nomor & PDF keluar dengan identitas PT A.
* **Skenario Demo 2 (PO Intercompany):** Login sebagai Admin **PT D (Distribusi)** $\rightarrow$ buat PO *2.000 kg SBB & 1.500 kg SBL* ke **PT B (RPA)** $\rightarrow$ data langsung muncul di *Intercompany Inbox* PT B.
* **Skenario Demo 3 (Owner View):** Login sebagai **Owner** $\rightarrow$ lihat *Dashboard Due Date* gabungan 4 PT dengan pemisahan jelas antara tagihan *Real Cash Out* (Vendor Luar) dan *Intercompany*.

---

## 6. Jalur Ekspansi (Fase 2+)
Fondasi Fase 1 sudah disiapkan agar modul lanjutan dapat ditambahkan tanpa *refactor* besar:
* **Order to Cash (O2C):** Penambahan modul `sales_orders` untuk penjualan PT D ke Customer, serta konversi *Intercompany Inbox* di PT A/B/C menjadi Sales Order otomatis.
* **Inventory / Gudang:** Menghubungkan *Goods Receipt* (P2P) untuk penambahan stok dan *Delivery Order* (O2C) untuk pengurangan stok per `business_unit_id`.
* **Finance / Accounting:** Menambahkan *mapping* COA pada transaksi *Vendor Invoice* dan *Payment* untuk pembentukan jurnal otomatis.