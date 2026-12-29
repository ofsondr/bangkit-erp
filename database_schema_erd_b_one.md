# Database Schema & ERD — B-ONE (Bangkit One)

Dokumen ini adalah rancangan skema database **Fase 1 (Procure to Pay Multi-Entity)** untuk **B-ONE (Bangkit One)** milik **Bangkit Corp** dengan arsitektur *Single-Database Multi-Tenancy* (4 PT dalam 1 database: PT A, B, C sebagai Farm/RPA dan PT D sebagai Distribusi).

**Rekomendasi Nama Database:** `bangkit_one_local` / `bangkit_one_staging` / `bangkit_one_prod`

---

## 1. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    business_units ||--o{ users : "has"
    business_units ||--o{ document_sequences : "tracks"
    business_units ||--o| vendors : "linked_as_internal_vendor"
    business_units ||--o{ purchase_requests : "owns"
    business_units ||--o{ purchase_orders : "owns"
    business_units ||--o{ goods_receipts : "owns"
    business_units ||--o{ vendor_invoices : "owns"
    business_units ||--o{ payments : "owns"

    vendors ||--o{ purchase_orders : "receives"
    vendors ||--o{ vendor_invoices : "issues"
    payment_terms ||--o{ purchase_orders : "applied_to"

    purchase_requests ||--o{ purchase_request_items : "contains"
    purchase_requests |o--o{ purchase_orders : "converted_to"
    items ||--o{ purchase_request_items : "referenced_in"

    purchase_orders ||--o{ purchase_order_items : "contains"
    items ||--o{ purchase_order_items : "ordered_in"

    purchase_orders ||--o{ goods_receipts : "fulfilled_by"
    goods_receipts ||--o{ goods_receipt_items : "contains"
    purchase_order_items ||--o{ goods_receipt_items : "received_as"

    purchase_orders ||--o{ vendor_invoices : "billed_by"
    vendor_invoices ||--o{ payments : "settled_by"

    users ||--o{ purchase_orders : "creates_or_approves"
    users ||--o{ audit_logs : "performs"
```

---

## 2. Aturan Teknis Database (Non-Negotiable)

1. **Multi-Entity Isolation:** Semua tabel transaksi wajib memiliki kolom `business_unit_id`.
2. **Composite Unique Numbering:** Nomor dokumen (`pr_number`, `po_number`, `gr_number`) **tidak boleh** unique secara global; wajib *composite unique* bersama `business_unit_id`.
3. **Financial Precision:** Seluruh kolom nominal uang/harga/subtotal wajib bertipe `DECIMAL(15, 2)`. Dilarang menggunakan `FLOAT` atau `DOUBLE`.
4. **Quantity Precision:** Seluruh kolom kuantitas (`qty`, `qty_received`) bertipe `DECIMAL(12, 2)` untuk mendukung satuan berat seperti `Kg` (misal `1250.50` kg).
5. **Concurrency-Safe Numbering:** Pembacaan dan increment `document_sequences.last_number` wajib menggunakan `DB::transaction()` + `lockForUpdate()`.

---

## 3. Rincian Tabel & Kolom

### A. Core Foundation

#### `business_units`
Menyimpan profil legal masing-masing PT dan format penomoran dokumennya.

| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `code` | `VARCHAR(20)` (UNIQUE) | Contoh: `PTA`, `PTB`, `PTC`, `PTD` |
| `name` | `VARCHAR(150)` | Nama resmi PT |
| `type` | `VARCHAR(30)` | `FARM`, `RPA`, `DISTRIBUTION` |
| `npwp` | `VARCHAR(30)` (NULL) | Nomor NPWP legal PT |
| `address` | `TEXT` (NULL) | Alamat untuk kop surat PO |
| `logo_path` | `VARCHAR(255)` (NULL) | Path file logo untuk cetak PDF PO |
| `bank_info` | `JSON` (NULL) | Info rekening bank PT |
| `po_number_format` | `VARCHAR(100)` | Contoh: `{seq}/PO-PTA/{roman_month}/{year}` |
| `seq_reset_period` | `VARCHAR(20)` | `MONTHLY` atau `YEARLY` |
| `po_approval_steps` | `TINYINT UNSIGNED` | Default `1`. Tiap tahap memerlukan approver berbeda. |
| `is_active` | `BOOLEAN` | Default `true` |
| `timestamps` | `TIMESTAMP` | `created_at`, `updated_at` |

#### `users`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `business_unit_id` | `BIGINT UNSIGNED` (FK, NULL) | `NULL` = akses Holding/Owner lintas PT |
| `name` | `VARCHAR(150)` | Nama lengkap |
| `email` | `VARCHAR(150)` (UNIQUE) | Email login |
| `password` | `VARCHAR(255)` | Hashed password |
| `role` | `VARCHAR(30)` | `OWNER`, `SUPERADMIN`, `ADMIN` (akses penuh lintas PT), `FINANCE_HOLDING`, `ADMIN_UNIT`, `APPROVER` |
| `is_active` | `BOOLEAN` | Default `true` |
| `timestamps` | `TIMESTAMP` | `created_at`, `updated_at` |

#### `document_sequences`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `business_unit_id` | `BIGINT UNSIGNED` (FK) | Referensi ke `business_units.id` |
| `doc_type` | `VARCHAR(20)` | `PR`, `PO`, `GR` |
| `period` | `VARCHAR(20)` | Contoh: `2026-12` (bulanan) atau `2026` (tahunan) |
| `last_number` | `INT UNSIGNED` | Default `0` |
| `timestamps` | `TIMESTAMP` | `created_at`, `updated_at` |
| **Constraint** | **UNIQUE** | `(business_unit_id, doc_type, period)` |

#### `audit_logs`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `user_id` | `BIGINT UNSIGNED` (FK, NULL) | Aktor yang melakukan perubahan |
| `business_unit_id` | `BIGINT UNSIGNED` (FK, NULL) | Konteks PT terkait |
| `auditable_type` | `VARCHAR(100)` | Model class (misal `PurchaseOrder`) |
| `auditable_id` | `BIGINT UNSIGNED` | ID record terkait |
| `action` | `VARCHAR(50)` | `CREATED`, `UPDATED`, `SUBMITTED`, `APPROVAL_RECORDED`, `APPROVED`, `REJECTED`, `CANCELLED`, `PARTIAL_RECEIVED`, `RECEIVED` |
| `old_values` | `JSON` (NULL) | Snapshot sebelum perubahan |
| `new_values` | `JSON` (NULL) | Snapshot setelah perubahan |
| `created_at` | `TIMESTAMP` | Waktu kejadian |

---

### B. Shared Master Data

#### `vendors`
Menampung supplier eksternal sekaligus PT internal (A/B/C) untuk kebutuhan transaksi *intercompany*.

| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `code` | `VARCHAR(30)` (UNIQUE) | Kode vendor |
| `name` | `VARCHAR(150)` | Nama vendor / PT |
| `npwp` | `VARCHAR(30)` (NULL) | NPWP vendor |
| `address` | `TEXT` (NULL) | Alamat vendor |
| `phone` | `VARCHAR(30)` (NULL) | Nomor kontak |
| `bank_account` | `TEXT` (NULL) | Info rekening pembayaran |
| `is_internal` | `BOOLEAN` | Default `false` (`true` jika PT internal grup) |
| `linked_business_unit_id` | `BIGINT UNSIGNED` (FK, NULL) | Diisi ID PT A/B/C jika `is_internal = true` |
| `is_active` | `BOOLEAN` | Default `true` |
| `timestamps` | `TIMESTAMP` | `created_at`, `updated_at` |

#### `items`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `sku` | `VARCHAR(50)` (UNIQUE) | Kode barang |
| `name` | `VARCHAR(150)` | Nama barang/jasa |
| `category` | `VARCHAR(30)` | `FEED`, `DOC`, `OVK`, `LIVE_BIRD`, `SBB_SBL`, `PACKAGING`, `LOGISTICS`, `OTHER` |
| `default_uom` | `VARCHAR(20)` | `Sak`, `Kg`, `Box`, `Ekor`, `Pcs`, `Trip` |
| `is_active` | `BOOLEAN` | Default `true` |
| `timestamps` | `TIMESTAMP` | `created_at`, `updated_at` |

#### `payment_terms`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `name` | `VARCHAR(50)` | Contoh: `COD`, `Net 7`, `Net 14`, `Net 30`, `Tempo Panen` |
| `days` | `INT UNSIGNED` | Jumlah hari untuk kalkulasi `due_date` |
| `description` | `VARCHAR(255)` (NULL) | Catatan tambahan |
| `timestamps` | `TIMESTAMP` | `created_at`, `updated_at` |

---

### C. Transaksi Procure to Pay (P2P)

#### `purchase_requests` *(Opsional untuk alur urgent di POC)*
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `business_unit_id` | `BIGINT UNSIGNED` (FK) | PT pembuat PR |
| `pr_number` | `VARCHAR(60)` | Nomor PR sesuai format PT |
| `requested_by` | `BIGINT UNSIGNED` (FK) | Referensi ke `users.id` |
| `request_date` | `DATE` | Tanggal permintaan |
| `status` | `VARCHAR(30)` | `DRAFT`, `SUBMITTED`, `APPROVED`, `REJECTED`, `CONVERTED` |
| `notes` | `TEXT` (NULL) | Catatan |
| `timestamps` | `TIMESTAMP` | `created_at`, `updated_at` |
| **Constraint** | **UNIQUE** | `(business_unit_id, pr_number)` |

#### `purchase_request_items`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `purchase_request_id` | `BIGINT UNSIGNED` (FK) | Cascade delete |
| `item_id` | `BIGINT UNSIGNED` (FK) | Referensi ke `items.id` |
| `qty` | `DECIMAL(12, 2)` | Jumlah diminta |
| `uom` | `VARCHAR(20)` | Satuan |
| `notes` | `VARCHAR(255)` (NULL) | Catatan per baris |

#### `purchase_orders`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `business_unit_id` | `BIGINT UNSIGNED` (FK) | PT pembuat PO |
| `vendor_id` | `BIGINT UNSIGNED` (FK) | Vendor eksternal atau PT internal |
| `purchase_request_id` | `BIGINT UNSIGNED` (FK, NULL) | Opsional jika dari PR |
| `payment_term_id` | `BIGINT UNSIGNED` (FK) | TOP yang disepakati |
| `po_number` | `VARCHAR(60)` | Nomor PO resmi sesuai format PT |
| `legacy_po_ref` | `VARCHAR(60)` (NULL) | Nomor PO lama dari Excel/Macro (untuk Open PO cut-off) |
| `order_date` | `DATE` | Tanggal PO |
| `expected_delivery_date` | `DATE` (NULL) | Estimasi pengiriman |
| `is_intercompany` | `BOOLEAN` | Disalin dari `vendors.is_internal` saat pembuatan |
| `status` | `VARCHAR(30)` | `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `PARTIAL_RECEIVED`, `RECEIVED`, `CANCELLED` |
| `required_approvals` | `TINYINT UNSIGNED` | Disalin dari pengaturan PT saat PO dibuat |
| `approval_count` | `TINYINT UNSIGNED` | Jumlah persetujuan yang tercatat, default `0` |
| `subtotal` | `DECIMAL(15, 2)` | Total sebelum pajak |
| `tax_amount` | `DECIMAL(15, 2)` | Default `0.00` |
| `total_amount` | `DECIMAL(15, 2)` | Grand total PO |
| `notes` | `TEXT` (NULL) | Syarat & catatan PO |
| `created_by` | `BIGINT UNSIGNED` (FK) | Pembuat PO |
| `approved_by` | `BIGINT UNSIGNED` (FK, NULL) | Approver PO |
| `approved_at` | `TIMESTAMP` (NULL) | Waktu approval |
| `timestamps` | `TIMESTAMP` | `created_at`, `updated_at` |
| **Constraint** | **UNIQUE** | `(business_unit_id, po_number)` |

#### `purchase_order_items`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `purchase_order_id` | `BIGINT UNSIGNED` (FK) | Cascade delete |
| `item_id` | `BIGINT UNSIGNED` (FK) | Referensi ke `items.id` |
| `description` | `VARCHAR(255)` (NULL) | Spesifikasi tambahan |
| `qty` | `DECIMAL(12, 2)` | Kuantitas dipesan |
| `uom` | `VARCHAR(20)` | Satuan (`Sak`, `Kg`, `Box`, `Ekor`, dll.) |
| `unit_price` | `DECIMAL(15, 2)` | Harga satuan |
| `subtotal` | `DECIMAL(15, 2)` | `qty * unit_price` |

#### `goods_receipts`
Konfirmasi penerimaan barang (*lightweight 3-way matching*, belum terhubung ke stok gudang).

| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `business_unit_id` | `BIGINT UNSIGNED` (FK) | PT penerima barang |
| `purchase_order_id` | `BIGINT UNSIGNED` (FK) | PO terkait |
| `gr_number` | `VARCHAR(60)` | Nomor penerimaan barang |
| `vendor_delivery_note_no` | `VARCHAR(100)` (NULL) | Nomor surat jalan dari vendor |
| `received_date` | `DATE` | Tanggal barang diterima |
| `received_by` | `BIGINT UNSIGNED` (FK) | User penerima |
| `notes` | `TEXT` (NULL) | Catatan kondisi barang |
| `timestamps` | `TIMESTAMP` | `created_at`, `updated_at` |
| **Constraint** | **UNIQUE** | `(business_unit_id, gr_number)` |

#### `goods_receipt_items`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `goods_receipt_id` | `BIGINT UNSIGNED` (FK) | Cascade delete |
| `purchase_order_item_id` | `BIGINT UNSIGNED` (FK) | Baris item PO terkait |
| `qty_received` | `DECIMAL(12, 2)` | Jumlah yang diterima |
| `uom` | `VARCHAR(20)` | Satuan |

#### `vendor_invoices`
Sumber utama data **Owner Dashboard (AP Aging & Due Date Monitoring)**.

| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `business_unit_id` | `BIGINT UNSIGNED` (FK) | PT tertagih |
| `purchase_order_id` | `BIGINT UNSIGNED` (FK) | PO terkait |
| `vendor_id` | `BIGINT UNSIGNED` (FK) | Vendor penagih |
| `invoice_number` | `VARCHAR(100)` | Nomor faktur dari vendor |
| `invoice_date` | `DATE` | Tanggal faktur |
| `due_date` | `DATE` | Auto-hitung dari `invoice_date + payment_term.days` |
| `total_amount` | `DECIMAL(15, 2)` | Total tagihan |
| `paid_amount` | `DECIMAL(15, 2)` | Total yang sudah dibayar (default `0.00`) |
| `payment_status` | `VARCHAR(20)` | `UNPAID`, `PARTIAL`, `PAID` |
| `is_intercompany` | `BOOLEAN` | Disalin dari PO untuk pemisah *Real Cash Out* vs *Intercompany* |
| `attachment_path` | `VARCHAR(255)` (NULL) | Scan/PDF invoice vendor |
| `timestamps` | `TIMESTAMP` | `created_at`, `updated_at` |
| **Index** | **INDEX** | `(business_unit_id, payment_status, due_date)` |
| **Index** | **INDEX** | `(is_intercompany, payment_status, due_date)` |

#### `payments`
| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `business_unit_id` | `BIGINT UNSIGNED` (FK) | PT pembayar |
| `vendor_invoice_id` | `BIGINT UNSIGNED` (FK) | Invoice yang dibayar |
| `payment_date` | `DATE` | Tanggal transfer/bayar |
| `amount` | `DECIMAL(15, 2)` | Nominal dibayar (mendukung pembayaran parsial) |
| `payment_method` | `VARCHAR(30)` | `TRANSFER`, `CASH`, `GIRO` |
| `reference_no` | `VARCHAR(100)` (NULL) | Nomor referensi bank / giro |
| `proof_path` | `VARCHAR(255)` (NULL) | Bukti transfer |
| `created_by` | `BIGINT UNSIGNED` (FK) | User pencatat |
| `timestamps` | `TIMESTAMP` | `created_at`, `updated_at` |

---

### D. Legacy Archive (Terisolasi)

#### `legacy_purchase_orders`
Tabel terpisah tanpa *Foreign Key* ke tabel transaksi utama. Murni untuk pencarian histori hasil *import* Excel/Macro lama.

| Kolom | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` (PK) | Auto-increment |
| `business_unit_name` | `VARCHAR(100)` | Nama PT dari data lama |
| `legacy_po_number` | `VARCHAR(100)` | Nomor PO lama |
| `vendor_name` | `VARCHAR(150)` | Nama vendor dari data lama |
| `po_date` | `DATE` (NULL) | Tanggal PO lama |
| `total_amount` | `DECIMAL(15, 2)` (NULL) | Nominal PO lama |
| `status_note` | `VARCHAR(100)` (NULL) | Status terakhir di Excel/Macro |
| `raw_payload` | `JSON` (NULL) | Seluruh baris mentah dari Excel/Macro |
| `imported_at` | `TIMESTAMP` | Waktu import |
| **Index** | **INDEX** | `(legacy_po_number)`, `(vendor_name)` |

### E. Public Lead Intake

`leads` menyimpan inquiry produk dari Company Profile. Data berisi `name`, `company` (opsional), `email`, `phone` (opsional), `product`, `message`, dan timestamps. Produk yang diterima adalah `LIVE_BIRD`, `SBB`, `SBL`, dan `OTHER`.
