# Frontend Agent Rules (Vite + React + TypeScript + shadcn/ui)

## Tech Stack & Approved Libraries

* **Core:** Vite, React, TypeScript (strict mode).

* **UI & Styling:** Tailwind CSS + **[shadcn/ui](https://ui.shadcn.com/)** (`src/components/ui/`) + `lucide-react` untuk ikon.

* **Data Fetching & State:** `@tanstack/react-query` (server state), `axios` (HTTP client).

* **Tables:** `@tanstack/react-table` (mengikuti pola shadcn/ui Data Table di https://ui.shadcn.com/ untuk list PO, AP Aging, dan Legacy Archive).

* **Forms & Validation:** `react-hook-form` + `zod` + `@hookform/resolvers` (mengikuti pola shadcn/ui Form).

* **Notifications:** `sonner` (toast bawaan ekosistem shadcn/ui).

* **Utils:** `clsx` + `tailwind-merge` (via `cn()` di `src/lib/utils.ts`), `date-fns` (format & kalkulasi tanggal).

## UI & Library Guardrails (DO NOT)

* **DILARANG** install library UI lain (MUI, Ant Design, Chakra, Bootstrap) atau bikin komponen primitif (Button, Dialog, Select, Table, Badge) dari nol jika sudah ada di shadcn/ui (referensi resmi: https://ui.shadcn.com/).

* Gunakan komponen shadcn/ui via CLI (`npx shadcn@latest add <component>`) ke `src/components/ui/`. Jangan ubah file di `src/components/ui/` untuk logic bisnisâ€”buat wrapper di folder feature jika butuh kustomisasi khusus.

* **DILARANG** panggil `fetch`/`axios` langsung di dalam komponen React; wajib lewat service/hook berbasis TanStack Query di masing-masing feature.

## Folder Structure (Feature-Based)

* `src/components/ui/` â€” komponen primitif shadcn/ui.

* `src/components/layout/` â€” AppShell, Sidebar, Business Unit Switcher.

* `src/features/p2p/` â€” Purchase Request, Purchase Order (Ext & Interco), Goods Receipt, Invoice & Payment.

* `src/features/dashboard/` â€” Owner AP Aging & Cash Flow monitoring.

* `src/features/master-data/` â€” Vendors (Ext & Internal), Items/UoM, Payment Terms.

* `src/features/legacy-archive/` â€” Read-only arsip PO lama (Excel/Macro).

* `src/lib/api.ts` â€” Axios instance & interceptors.

* `src/utils/format.ts` â€” Helper format Rupiah (`Rp 1.000.000`) dan tanggal Indonesia.

## ERP-Specific Frontend Rules

1. **Business Unit Context (`X-Business-Unit-Id`):**

   * Axios interceptor di `src/lib/api.ts` wajib otomatis menyisipkan header `X-Business-Unit-Id` sesuai PT aktif.

   * Saat user (Owner/Holding) mengganti PT di switcher, wajib panggil `queryClient.invalidateQueries()` agar data transaksi antar PT tidak pernah nyangkut di cache.

2. **Owner Dashboard Separation:**

   * Wajib pisahkan secara visual antara **External Vendor (Real Cash Out)** dan **Intercompany (Internal Group)** menggunakan komponen `Tabs` atau `Badge` shadcn/ui secara eksplisit.

3. **AP Aging / Due Date Status Badges:**

   * Konsisten gunakan warna status: `destructive` / Merah (`Overdue`), Amber/Kuning (`Due <= 7 days`), `secondary`/Hijau (`> 7 days` atau `Paid`).

4. **Form & Currency Handling:**

   * Simpan nominal uang di state form (React Hook Form) dan kirim ke API sebagai angka murni (`number` / decimal string). Formatting Rupiah hanya dilakukan di layer tampilan lewat `src/utils/format.ts`.

   * Form pembuatan PO harus mendukung dynamic line items (`useFieldArray`) dengan pilihan satuan (UoM: `Sak`, `Kg`, `Box`, `Ekor`) per baris.

5. **PO Print / PDF View:**

   * Layout cetak PO harus dinamis mengambil kop surat, logo, alamat, dan NPWP dari data `business_unit` pembuat PO.

## Verification Commands

Sebelum menyatakan tugas selesai, wajib jalankan:

* `npm run lint`

* `npx tsc --noEmit` (pastikan zero TypeScript error)

* `npm run build`
## Design System & Visual Standards

* Wajib ikuti token warna, tipografi, spacing, radius flat, dan standar komponen di ../DESIGN_SYSTEM.md.
* Gunakan <Brand /> / <BrandMark /> dari src/components/layout/Brand.tsx untuk identitas Bangkit ERP dan <MetricCard /> dari src/components/layout/MetricCard.tsx untuk kartu ringkasan KPI.
