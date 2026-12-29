# Bangkit ERP Design System

Dokumentasi standar visual, token, dan komponen untuk frontend **Bangkit ERP** (`Vite + React + TypeScript + Tailwind CSS v4 + shadcn/ui`).

---

## 1. Prinsip Desain

1. **Flat & Serius (Enterprise-First)**
   - Gunakan permukaan datar (`bg-card`) dengan garis batas tipis 1px (`border-border`).
   - Hindari shadow berlebihan, glassmorphism (`backdrop-blur`), gradasi dekoratif, atau sudut kapsul besar (`rounded-3xl`, `rounded-4xl`) pada kontainer data.
2. **Hierarki Data yang Jelas**
   - Semua angka nominal Rupiah, jumlah transaksi, tanggal, dan persentase **wajib** memakai `tabular-nums` agar rata kolom dan mudah dipindai.
   - Pisahkan secara visual antara **External / Real Cash Out** (`primary`) dan **Intercompany / Internal Group** (`intercompany`).
3. **Satu Sumber Token Semantik**
   - Dilarang memakai kelas warna mentah Tailwind (`text-red-500`, `bg-gray-100`, hex langsung) di komponen fitur atau UI. Semua warna harus melalui token semantik di `frontend/src/index.css`.

---

## 2. Identitas & Logo

- **Logo resmi**: Siluet ayam berdiri sendiri (*standalone chicken mark*), vektor SVG original ringan tanpa bingkai, tanpa badge, dan tanpa teks B-ONE.
- **Lokasi aset**:
  - Komponen React: `BrandMark` & `Brand` di `frontend/src/components/layout/Brand.tsx`
  - Aset cetak/dokumen (PO & SO fallback): `frontend/src/assets/bangkit-chicken.svg`
  - Favicon adaptif (light/dark): `frontend/public/favicon.svg`
- **Aturan pemakaian**:
  - Sidebar terbuka: `<Brand collapseWithSidebar compact />` (ikon ayam + wordmark `Bangkit ERP`).
  - Sidebar diciutkan (*collapsed*): tampilkan hanya `<BrandMark />`.
  - Halaman login panel gelap/navy: `<Brand tone="inverse" />`.
  - Kop dokumen cetak PO/SO: gunakan logo custom PT jika tersedia, fallback ke `bangkit-chicken.svg`.
  - Jangan tambahkan kotak putih (`dark:bg-white`) pada logo SVG karena `BrandMark` menggunakan `currentColor`.

---

## 3. Token Warna (`frontend/src/index.css`)

### Permukaan & Teks

| Token | Light | Dark | Pemakaian |
| :--- | :--- | :--- | :--- |
| `--background` | `#f8fafc` | `#0b1222` | Kanvas halaman utama |
| `--card` | `#ffffff` | `#131d31` | Kartu, tabel, panel form, header |
| `--popover` | `#ffffff` | `#162238` | Dialog, dropdown, popover, toast |
| `--muted` | `#f1f5f9` | `#1b2842` | Header tabel, area sekunder, chip netral |
| `--foreground` | `#0f172a` | `#f8fafc` | Teks utama |
| `--muted-foreground` | `#475569` | `#9fb0c9` | Label sekunder, metadata, deskripsi |
| `--border` | `#e2e8f0` | `#25344f` | Garis batas kartu, tabel, pemisah |
| `--input` | `#cbd5e1` | `#36496b` | Garis batas kontrol form |

### Brand & Aksi

| Token | Light | Dark | Pemakaian |
| :--- | :--- | :--- | :--- |
| `--primary` | `#0f2557` | `#93b4ff` | Aksi utama, fokus aktif, identitas Bangkit |
| `--primary-foreground` | `#ffffff` | `#0b193d` | Teks di atas tombol/panel primary |
| `--secondary` | `#eaf0f8` | `#1e3052` | Aksi sekunder & highlight halus |
| `--accent` | `#eef2f8` | `#1e3052` | Hover baris/menu aktif |
| `--ring` | `#0f2557` | `#93b4ff` | Focus ring aksesibilitas |

### Status Semantik & Domain ERP

| Status | Surface | Border | Foreground/Ink | Pemakaian |
| :--- | :--- | :--- | :--- | :--- |
| **Overdue / Destructive** | `--destructive-surface` | `--destructive-border` | `--destructive-ink` | Invoice jatuh tempo, status `REJECTED`/`CANCELLED`/`RETURNED`, error |
| **Warning / Due <= 7d** | `--warning-surface` | `--warning-border` | `--warning-foreground` | Jatuh tempo <= 7 hari, status `SUBMITTED`/`PENDING_APPROVAL`/`PARTIAL`/`DELIVERED`/`INVOICED` |
| **Success / Paid** | `--success-surface` | `--success-border` | `--success-foreground` | Jatuh tempo > 7 hari, status `PAID`/`APPROVED`/`RECEIVED`, aktif |
| **Intercompany** | `--intercompany-surface` | `--intercompany-border` | `--intercompany-ink` | Transaksi & pihak internal antar-PT |

---

## 4. Tipografi

- **Font utama**: `Inter Variable` (`@fontsource-variable/inter/standard.css` dengan axis `wght` + `opsz` dan `font-optical-sizing: auto`), OpenType `cv02`, `cv03`, `cv04`, `cv11`, serta fallback sistem rapi (`Inter`, `ui-sans-serif`, `system-ui`, `-apple-system`, `Segoe UI`, `Roboto`, `Helvetica Neue`, `Arial`, `Noto Sans`, `sans-serif`).
- **Font monospace**: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace` untuk SKU, NPWP, format PO, dan kode akun.
- **Angka & Keuangan**: `font-variant-numeric: tabular-nums` aktif otomatis pada tabel, input angka, dan chart, serta gunakan kelas `tabular-nums` pada KPI/nominal Rupiah.

| Peran | Kelas Standar | Ukuran |
| :--- | :--- | :--- |
| Judul Halaman (`h1`) | `text-xl font-semibold tracking-tight sm:text-2xl` | 20px / 24px |
| Deskripsi Halaman | `text-sm text-muted-foreground` | 14px |
| Judul Kartu / Bagian (`CardTitle`) | `text-base font-semibold tracking-tight` | 16px |
| Nilai KPI (`MetricCard`) | `text-2xl font-semibold tracking-tight tabular-nums` (atau `text-xl` untuk nominal panjang) | 24px / 20px |
| Teks Isi & Sel Tabel | `text-sm` | 14px |
| Header Tabel (`TableHead`) | `text-xs font-semibold tracking-wider uppercase text-muted-foreground` | 12px |
| Label Form (`FieldLabel`) | `text-sm font-medium` | 14px |
| Badge / Metadata / Helper | `text-xs font-medium` | 12px |

---

## 5. Spacing, Radius & Elevasi

- **Workspace Container**: `max-w-7xl`, gutter horizontal `--workspace-gutter` (`16px` mobile, `28px` desktop), jarak vertikal antar blok halaman `gap-6` (`gap-7` dari header ke konten).
- **Card Padding**: `--card-padding` (`16px` mobile, `20px` desktop), header `py-4`, footer `py-3.5`.
- **Form Rhythm**:
  - `FieldGroup`: `gap-5` (20px antar field).
  - `Field`: `gap-2` (8px antara label, kontrol, dan pesan error).
- **Skala Radius**:
  - `rounded-xl` (`12px`): Card, MetricCard, Dialog, AlertDialog, Popover, SelectContent, Toast.
  - `rounded-lg` (`10px`): Input, InputGroup, SelectTrigger, DatePicker, Textarea, sub-card internal.
  - `rounded-full`: Button, Badge/StatusBadge, TabsList/TabsTrigger, Progress.
- **Elevasi**:
  - Kartu, tabel, dan header: **flat** (`shadow-none`, hanya `border`).
  - Overlay melayang (Select, Popover, Dialog, Toast): `border` 1px + shadow tipis fungsional (`shadow-sm` / `shadow-md`).

---

## 6. Standar Komponen Inti

### Button (`src/components/ui/button.tsx`)
- Varian standar: `default` (aksi primer 1 per konteks), `outline` (aksi sekunder/toolbar), `secondary` (aksi pendukung), `ghost` (ikon/navigasi), `destructive` / `destructive-outline` (aksi berisiko).
- Bentuk pil rapi (`rounded-full`) untuk aksi yang tegas dan mudah dibedakan dari input form (`rounded-lg`).
- Ukuran standar: `default` (`h-9`, kontrol kerja ERP), `sm` (`h-8`, aksi dalam kartu/baris), `lg` (`h-10`, CTA form), `xl` (`h-11`, halaman autentikasi), `icon` (`size-9`).

### Form Controls (`input.tsx`, `input-group.tsx`, `select.tsx`, `textarea.tsx`, `DatePicker.tsx`, `CurrencyInput.tsx`)
- Tinggi default seragam `h-9` (36px) agar search bar, select filter, date picker, dan button sejajar rapi dan nyaman digunakan.
- Latar seragam `bg-card dark:bg-input/25` dengan `border border-input` dan `rounded-lg`.
- `InputGroup` tidak lagi memerlukan override kelas radius/border di halaman pemakai.

### Table & DataTable (`table.tsx`, `DataTable.tsx`)
- Header seragam: `bg-muted/35`, tinggi `h-11`, teks `text-[11px] font-semibold uppercase tracking-[0.04em] text-muted-foreground`.
- Baris seragam: `border-b border-border/75`, padding sel `py-3.5 px-(--card-padding)`, hover `hover:bg-muted/35`.
- Kolom angka/nominal selalu rata kanan (`text-right tabular-nums`).

### Badge & Status (`badge.tsx`, `StatusBadge.tsx`)
- Bentuk pil flat rapi (`rounded-full border`) dengan warna semantik Bangkit.
- Gunakan `StatusBadge` untuk status dokumen (PO, PR, SO, DO, Invoice, Return) dan `DueDateBadge` untuk bucket aging agar pemetaan warna konsisten di seluruh modul.

### MetricCard (`src/components/layout/MetricCard.tsx`)
- Gunakan `<MetricCard />` untuk semua ringkasan KPI di atas tabel (Customers, Sales Orders, Deliveries, AR Invoices, Payment Receipts) alih-alih menulis `<div>` kartu manual berulang.
- Mendukung `tone` (`default`, `primary`, `success`, `warning`, `destructive`), `size` (`default` untuk hitungan, `compact` untuk nominal Rupiah), `hint`, serta mode filter interaktif (`onClick` + `active`).
