# Phase 1.5 Polish & Pre-Go-Live Plan — Bangkit One (B-ONE)

Dokumen ini berisi daftar penyempurnaan (*polish*) dan fitur operasional tambahan di atas fondasi **Fase 1 / Demo POC** agar **B-ONE** siap dipakai harian (*production-ready*) tanpa melanggar *hard boundaries* Fase 2+ (belum menyentuh Inventory/Stok, O2C penuh, maupun Jurnal Akuntansi/COA).

---

## 1. Master Data & User Management (Operasional Harian)

Menggantikan ketergantungan pada *seeder* agar tim internal bisa mengelola data sendiri langsung dari web.

* **CRUD Vendors:** Tambah/edit/nonaktifkan vendor eksternal, lengkapi NPWP, rekening bank, dan kontak. *(Proteksi: vendor internal `is_internal = true` tidak boleh dihapus/diubah link PT-nya oleh Admin Unit).*
* **CRUD Items & UoM:** Tambah/edit katalog barang (`FEED`, `DOC`, `OVK`, `LIVE_BIRD`, `SBB_SBL`, `PACKAGING`, `LOGISTICS`, `OTHER`) dan `default_uom`.
* **CRUD Payment Terms (TOP):** Kelola daftar tempo pembayaran (`days` & deskripsi).
* **Profil Business Unit (Holding/Admin):** Edit alamat kop surat, NPWP, info rekening, upload logo PT, dan pengaturan `po_approval_steps`.
* **User Management (Holding/Superadmin):** Tambah user baru, assign `role` (`OWNER`, `FINANCE_HOLDING`, `ADMIN_UNIT`, `APPROVER`), assign `business_unit_id`, dan toggle `is_active` / reset password.

---

## 2. Executive Polish (Owner & Finance Pusat)

* **Widget "Menunggu Persetujuan Anda" di Dashboard:**
  * Khusus role `OWNER` dan `APPROVER`.
  * Menampilkan daftar PO berstatus `PENDING_APPROVAL` lintas 4 PT (atau sesuai PT approver) lengkap dengan tombol *Quick Review / Approve* tanpa perlu berpindah-pindah menu.
* **Export Excel / CSV (AP Aging & Rekap PO):**
  * Tombol **Export Excel/CSV** di halaman **Owner Dashboard (AP Aging)** dan **Daftar PO** yang menghormati filter aktif (PT, rentang tanggal, status, dan tab *Real Cash Out* vs *Intercompany*).
  * Memudahkan tim finance melakukan rekap mingguan/bulanan sebelum modul Akuntansi Fase 2 tersedia.
* **Grafik Ringkas (shadcn/ui Chart):**
  * **Pengeluaran per PT (Bulan Ini):** Perbandingan total PO/Invoice antar `BSSP`, `GSS`, `MMM`, dan `BMU`.
  * **Top 5 Vendor Terbesar:** Menampilkan vendor dengan total tagihan terbesar (khusus *Real Cash Out*).
* **Tombol "Copy Ringkasan Jatuh Tempo (WhatsApp)":**
  * Menghasilkan teks terformat rapi berisi ringkasan tagihan *Overdue* dan *Due ≤ 7 hari* (khusus *Real Cash Out*) yang siap di-paste ke grup WhatsApp direksi/finance.

---

## 3. UX Operasional (Admin Lapangan & Approver)

* **Duplicate / Repeat Order PO:**
  * Tombol **"Duplicate PO"** di halaman detail PO untuk menyalin vendor, TOP, dan seluruh baris item (`purchase_order_items`) ke draf PO baru.
  * Sangat krusial untuk pembelian berulang (pakan, kemasan, order *intercompany* mingguan).
* **Alasan Reject & Alur Revisi PO:**
  * Wajibkan input `rejection_reason` saat *Approver* menolak PO (dicatat di `audit_logs` dan ditampilkan di banner detail PO).
  * Tambahkan aksi **"Revisi & Ajukan Ulang"** agar Admin Unit bisa memperbaiki draf PO yang ditolak tanpa membuat dokumen baru dari awal.
* **In-App Notification Bell:**
  * Ikon lonceng di navbar untuk notifikasi event penting:
    * PO baru masuk ke antrean *Approver*.
    * PO disetujui / ditolak (ke Admin pembuat).
    * **Intercompany PO baru** masuk ke *Intercompany Inbox* PT Principal (`BSSP`, `GSS`, `MMM`).

---

## 4. Realita Bisnis & Persiapan Cut-Off

* **Pengecualian Pembayaran DP / Cash Before Delivery:**
  * Menambahkan fleksibilitas di luar kunci ketat `RECEIVED`: jika TOP bertipe `Cash` / `0 hari` atau terdapat opsi **Advance Payment / DP** pada PO berstatus `APPROVED`, Finance dapat mencatat pembayaran di muka (terbatas maksimal sesuai nilai PO) dengan catatan audit yang jelas.
* **Import CSV/Excel untuk Legacy PO Archive:**
  * Fitur upload file CSV/Excel (dilengkapi *download template* standar) di halaman **PO Archive** khusus role Holding/Admin untuk mempermudah migrasi histori Excel/Macro lama saat *cut-off*.
* **Optimasi Mobile View (Khusus Approval):**
  * Pastikan **Owner Dashboard** dan **Halaman Detail PO (Approve/Reject)** nyaman diakses lewat layar smartphone (responsif, tombol aksi mudah dijangkau ibu jari).

---

## 5. Urutan Prioritas Eksekusi

| Batch | Fokus | Item Utama |
| :--- | :--- | :--- |
| **Batch 1 (Must-Have Go-Live)** | Operasional Harian & Finance | UI CRUD Master Data & User Management, Export Excel/CSV (AP Aging & PO), Pengecualian Pembayaran DP/Cash. |
| **Batch 2 (High-Impact Polish)** | Kecepatan Kerja Owner & Admin | Widget Pending Approval di Dashboard, Duplicate/Repeat Order PO, Alasan Reject + Revisi PO, Grafik Ringkas (shadcn/ui Chart). |
| **Batch 3 (Nice-to-Have)** | Kenyamanan & Migrasi | Tombol Copy Ringkasan WA, In-App Notification Bell, Import CSV Legacy Archive, Polish Mobile Approval View. |