# Backend Agent Rules (Laravel PHP)

## Architecture & Code Style
- Gunakan pendekatan Modular/Service-oriented: Controller tetap tipis (validasi via FormRequest, response via API Resource), taruh business logic di `app/Services/` atau `app/Actions/`.
- Ikuti standar PSR-12 / Laravel Pint.

## Non-Negotiable Database & Domain Rules
1. **Multi-Entity Isolation:** Semua tabel transaksi (`purchase_orders`, `goods_receipts`, `vendor_invoices`, `payments`) WAJIB punya `business_unit_id`. Pastikan query untuk Admin Unit ter-scope ke PT-nya sendiri agar data antar PT tidak pernah bocor.
2. **Composite Unique Numbering:** `po_number` TIDAK BOLEH unique secara global. Wajib composite unique `(business_unit_id, po_number)`.
3. **Concurrency-Safe Numbering:** Generate nomor PO via tabel `document_sequences` WAJIB dibungkus `DB::transaction()` dan `lockForUpdate()` untuk mencegah nomor dobel.
4. **Intercompany Flag:** Vendor internal (PT A/B/C) disimpan di tabel `vendors` dengan `is_internal = true` dan `linked_business_unit_id`.
5. **Financial Precision:** Semua kolom uang/harga/subtotal WAJIB pakai tipe `decimal(15, 2)`. DILARANG pakai `float` atau `double`.
6. **Audit Trail:** Setiap perubahan status PO (Draft -> Approved -> Rejected -> Cancelled) wajib mencatat `user_id` dan `timestamp`.

## Verification Commands
Sebelum menyatakan tugas selesai, wajib jalankan:
- `php artisan test` (pastikan feature test multi-entity & numbering lulus)
- `./vendor/bin/pint --test`