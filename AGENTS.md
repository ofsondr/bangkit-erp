# Project Context — Custom Poultry ERP (Multi-Entity)

## Business Architecture
- 4 PT dalam 1 database (Hub-and-Spoke): PT A, B, C (Farm/RPA) -> PT D (Distribusi) -> Customer.
- Detail lengkap arsitektur ada di `architecture_project_plan.md`. Wajib baca `architecture_project_plan.md` sebelum membuat fitur baru.

## Phase 1 / POC Scope (Strict)
- Core: Procure to Pay (PR opsional, PO Eksternal & Intercompany, Approval, Simple GR, Vendor Invoice & Due Date, Payment Tracking).
- Monitoring: Owner Dashboard (AP Aging, toggle Real Cash Out vs Intercompany).
- Supporting: Legacy PO Archive (read-only), Public Lead Intake API (untuk Company Profile).

## Hard Boundaries (DO NOT BUILD YET)
- JANGAN buat fitur potong stok gudang (Inventory), Delivery Order, Sales Order penuh, atau Jurnal Akuntansi/COA di fase ini.
- JANGAN ubah format penomoran PO antar PT menjadi seragam; tiap PT punya format sendiri.
- JANGAN campur data Legacy PO (Excel/Macro) ke tabel transaksi utama.

## Cross-Repo API Contract
- Base URL: `/api/v1`
- Context PT aktif dikirim lewat header `X-Business-Unit-Id` (kecuali endpoint lintas-PT khusus Owner/Holding).
- Format tanggal API selalu ISO-8601 (`YYYY-MM-DD`). Nominal uang dikirim sebagai numeric/string decimal, bukan formatted string.