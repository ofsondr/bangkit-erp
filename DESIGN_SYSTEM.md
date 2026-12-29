# Bangkit ERP Design System

Dokumentasi standar visual, token, skala tipografi, ritme spacing 4/8, dimensi komponen, dan aturan interaksi untuk frontend **Bangkit ERP** (`Vite + React + TypeScript + Tailwind CSS v4 + shadcn/ui + Hugeicons`).

Seluruh nilai di dokumen ini **terkunci** pada `frontend/src/index.css` dan komponen primitif di `frontend/src/components/ui/` serta `frontend/src/components/layout/`. Dilarang menambah ukuran font arbitrer (`text-[11px]`, `text-[1.625rem]`), tracking arbitrer (`tracking-[-0.025em]`), atau spacing di luar grid 4/8 (`gap-3.5`, `gap-5`, `gap-7`, `p-3.5`, `p-5`, `px-7`).

---

## 1. Prinsip Desain

1. **Flat, Tenang & Nyaman Dipakai Seharian (Enterprise-First)**
   - Gunakan permukaan datar (`bg-card`) dengan garis batas tipis 1px (`border-border`).
   - Hindari shadow berat, glassmorphism (`backdrop-blur`), gradasi dekoratif, atau sudut kapsul besar pada kontainer data.
2. **Presisi Grid 4/8 & Hierarki Visual Konsisten**
   - Setiap jarak antar elemen menggunakan kelipatan **4px** (mikro) dan **8px** (layout mayor): `4, 8, 12, 16, 24, 32, 48, 64px`.
   - Garis tepi kiri/kanan Topbar, Judul Halaman, MetricCard, Card, Table, dan Footer sejajar lurus di dalam page container `max-w-7xl` dengan `--workspace-gutter` dan `--card-padding` yang sama.
3. **Zero Layout-Shift (Anti-Jeglek)**
   - `html { scrollbar-gutter: stable; }` menjaga lebar halaman stabil saat berpindah halaman pendek/panjang atau membuka dialog.
   - Tidak ada `active:scale-*`, `active:translate-y-*`, atau perubahan ketebalan font (`font-medium` tetap `font-medium` saat aktif/hover) maupun ketebalan border (`1px` tetap `1px`).
   - Overlay (`SelectContent`, `PopoverContent`, `DialogContent`, `AlertDialogContent`) memakai transisi fade halus (`fade-in-0 duration-100`) tanpa efek loncat/zoom berlebihan.
   - Tombol loading mempertahankan lebar asli label menggunakan placeholder `invisible` + spinner terpusat.
4. **Satu Sumber Token Semantik**
   - Dilarang memakai kelas warna mentah Tailwind (`text-red-500`, `bg-gray-100`, hex langsung) di komponen fitur atau UI. Semua warna harus melalui token semantik di `frontend/src/index.css`.
   - Semua nominal Rupiah, angka transaksi, jumlah item, dan persentase **wajib** memakai `tabular-nums`.

---

## 2. Identitas, Logo & Ikon

- **Ikon resmi**: Seluruh ikon UI wajib menggunakan **Hugeicons** (`@hugeicons/react` + `@hugeicons/core-free-icons`) melalui wrapper terpusat `frontend/src/components/icons.tsx` (`strokeWidth = 1.75` default). Dilarang mengimpor `lucide-react` atau `reicon-react`.
- **Logo resmi**: Ikon geometris lapisan bertumpuk berbasis **Hugeicons (`Layers01Icon`)** dalam warna Bangkit navy (`--primary`), melambangkan sistem ERP terintegrasi multi-PT/multi-unit tanpa siluet ayam.
- **Lokasi aset**:
  - Komponen React: `BrandMark` & `Brand` di `frontend/src/components/layout/Brand.tsx`
  - Aset cetak/dokumen (PO, PO Pelanggan & SO fallback): `frontend/src/assets/bangkit-brand.svg`
  - Favicon adaptif (light/dark): `frontend/public/favicon.svg`
- **Aturan pemakaian**:
  - Sidebar terbuka: `<Brand collapseWithSidebar compact />` (`Layers` `size-5` dalam kotak `size-8 rounded-lg` + wordmark `Bangkit ERP`).
  - Sidebar diciutkan (*collapsed*): tampilkan hanya `<BrandMark />` terpusat.
  - Halaman login: layout satu kolom terpusat yang tenang dan profesional (`<Brand />` + kartu masuk `max-w-md` datar).
  - Kop dokumen cetak PO/SO: gunakan logo custom PT jika tersedia, fallback ke `bangkit-brand.svg`.

---

## 3. Token Warna (`frontend/src/index.css`)

### Permukaan & Teks

| Token | Light | Dark | Pemakaian |
| :--- | :--- | :--- | :--- |
| `--background` | `#f8fafc` | `#0b1222` | Kanvas halaman utama |
| `--card` | `#ffffff` | `#131d31` | Kartu, tabel, panel form, topbar |
| `--popover` | `#ffffff` | `#162238` | Dialog, dropdown, popover, toast |
| `--muted` | `#f1f5f9` | `#1b2842` | Header tabel, area sekunder, sub-card inset |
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
| `--ring` | `#0f2557` | `#93b4ff` | Focus ring aksesibilitas (`ring-2 ring-ring/25`) |

### Status Semantik & Domain ERP

| Status | Surface | Border | Foreground/Ink | Pemakaian |
| :--- | :--- | :--- | :--- | :--- |
| **Overdue / Destructive** | `--destructive-surface` | `--destructive-border` | `--destructive-ink` | Invoice jatuh tempo, status `REJECTED`/`CANCELLED`/`RETURNED`/`DITOLAK`, galat |
| **Warning / Due <= 7d** | `--warning-surface` | `--warning-border` | `--warning-foreground` | Jatuh tempo <= 7 hari, status `DITERIMA`/`SUBMITTED`/`PENDING_APPROVAL`/`PARTIAL`/`DELIVERED`/`INVOICED` |
| **Success / Paid** | `--success-surface` | `--success-border` | `--success-foreground` | Jatuh tempo > 7 hari, status `PAID`/`APPROVED`/`RECEIVED`/`TERKONVERSI`, aktif |
| **Intercompany** | `--intercompany-surface` | `--intercompany-border` | `--intercompany-ink` | Transaksi & pihak internal antar-PT |

---

## 4. Skala Tipografi (Terkunci)

- **Font utama**: `Inter Variable` (`@fontsource-variable/inter/standard.css`, `font-optical-sizing: auto`, OpenType `cv02`, `cv03`, `cv04`, `cv11`).
- **Font monospace**: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace` untuk SKU, NPWP, nomor PO/SO, kode akun.
- **Angka & Keuangan**: `tabular-nums` aktif otomatis pada tabel, input angka, chart, KPI, dan total.

| Peran | Kelas Standar (Terkunci) | Ukuran / Line-Height | Tracking | Pemakaian |
| :--- | :--- | :--- | :--- | :--- |
| **Display / Hero KPI** | `text-3xl font-semibold leading-tight tracking-tight` | `30px` / `1.25` | `tracking-tight` | Total headline AP/AR Aging, judul hero Login |
| **Judul Halaman (`h1`)** | `text-2xl font-semibold leading-snug tracking-tight` | `24px` / `1.375` | `tracking-tight` | Judul halaman di `AppShell`, judul kartu Login |
| **Nilai KPI (`MetricCard`)** | `text-2xl font-semibold leading-none tracking-tight tabular-nums` (compact: `text-lg leading-snug`) | `24px` (`18px` compact) | `tracking-tight` | Kartu ringkasan KPI (`MetricCard`) |
| **Judul Dialog & Total Akhir** | `text-lg font-semibold leading-snug tracking-tight` | `18px` / `1.375` | `tracking-tight` | `DialogTitle`, `AlertDialogTitle`, nomor dokumen, Grand Total footer |
| **Judul Kartu (`CardTitle`)** | `text-base font-semibold leading-snug tracking-tight` | `16px` / `1.375` | `tracking-tight` | `CardTitle`, judul sub-bagian, `EmptyTitle` |
| **Menu Navigasi Sidebar** | `text-(length:--text-nav) font-medium leading-snug` | `15px` (`0.9375rem`) | `normal` | Item menu `SidebarMenuButton` & wordmark sidebar |
| **Teks Isi, Tabel, Kontrol, Label** | `text-sm leading-normal` (`font-medium` untuk label & tombol) | `14px` / `1.5` | `normal` | Sel tabel, input, select, tombol, `FieldLabel`, deskripsi halaman |
| **Caption, Helper, Badge, Error** | `text-xs leading-normal` (`font-medium` untuk badge/error) | `12px` / `1.5` | `normal` | `FieldDescription`, `FieldError`, badge, timestamp, footer |
| **Overline & Header Tabel** | `text-xs font-semibold uppercase tracking-wide text-muted-foreground` | `12px` / `1.5` | `tracking-wide` | `TableHead`, `SidebarGroupLabel`, eyebrow dokumen |

---

## 5. Skala Spacing 4/8, Page Container & Radius (Terkunci)

### Grid Spacing 4/8

Hanya gunakan token kelipatan 4px (mikro) dan 8px (struktur):

| Token Tailwind | Nilai | Peran Standar |
| :--- | :--- | :--- |
| `gap-1` / `p-1` | `4px` | Jarak judul ke sub-label rapat, jarak antar item menu sidebar |
| `gap-2` / `p-2` | `8px` | Jarak label form ke kontrol (`Field`), tombol dalam toolbar, badge berderet |
| `gap-3` / `p-3` | `12px` | Jarak kolom form padat, padding dalam sel tabel (`py-3`), ikon ke teks sidebar |
| `gap-4` / `p-4` | `16px` | Padding mobile kartu (`--card-padding`), grid KPI (`MetricCard`), sub-card inset (`p-4`), `FieldGroup`, `CardHeader`/`CardFooter` (`py-4`) |
| `gap-6` / `p-6` | `24px` | Padding desktop kartu (`--card-padding` `sm:`), jarak vertikal antar seksi halaman, `DialogContent`/`AlertDialogContent` (`p-6 gap-6`) |
| `gap-8` / `p-8` | `32px` | Gutter horizontal desktop (`lg:`), padding vertikal halaman desktop (`sm:py-8`) |

### Page Container & Shell (`AppShell.tsx`)

- **Max width**: `--page-max-width: 80rem` (`max-w-7xl`, `1280px`), terpusat dengan `mx-auto w-full`.
- **Horizontal gutter (`--workspace-gutter`)**: `16px` (`1rem`, mobile) → `24px` (`1.5rem`, `sm:`) → `32px` (`2rem`, `lg:`). Diterapkan seragam pada isi Topbar, konten `<section>`, dan `<footer>`.
- **Topbar**: `sticky top-0 z-10 h-16` (`64px`), `border-b border-border bg-card`.
- **Main Section**: `flex-1 flex-col gap-6 px-(--workspace-gutter) py-6 sm:py-8`.
- **Footer**: `mt-auto border-t border-border bg-card` dengan isi `mx-auto max-w-7xl px-(--workspace-gutter) py-4 text-xs text-muted-foreground`. Selalu menempel rapi di dasar viewport (via `SidebarInset` `min-h-svh flex flex-col`) pada halaman pendek maupun panjang.

### Card Padding (`card.tsx` & `MetricCard.tsx`)

- **Token**: `--card-padding` = `16px` (`1rem`) pada `< 640px`, `24px` (`1.5rem`) pada `>= 640px`.
- **CardHeader**: `px-(--card-padding) py-4 border-b border-border/80`.
- **CardContent**: `px-(--card-padding) py-(--card-padding)` (gunakan prop `flush` untuk tabel full-bleed agar kolom pertama & terakhir tetap sejajar via `first:pl-(--card-padding) last:pr-(--card-padding)`).
- **CardFooter**: `px-(--card-padding) py-4 border-t border-border/80 bg-muted/25`.
- **MetricCard**: `px-(--card-padding) py-4 rounded-xl border border-border bg-card`.
- **Inset / Nested Sub-Card** (di dalam `CardContent`): `rounded-lg border border-border/80 bg-muted/20 p-4`.

### Skala Radius (Integer Grid 4px, Tanpa Setengah Piksel)

| Token CSS | Kelas Tailwind | Ukuran | Pemakaian |
| :--- | :--- | :--- | :--- |
| `--radius-xs` | `rounded-xs` | `4px` | Checkbox, chip kode mikro |
| `--radius-sm` | `rounded-sm` | `6px` | Item dropdown (`SelectItem`) |
| `--radius-lg` | `rounded-lg` | `8px` | `Input`, `InputGroup`, `SelectTrigger`, `Textarea`, `DatePicker`, `SidebarMenuButton`, `Alert`, sub-card inset |
| `--radius-xl` | `rounded-xl` | `12px` | `Card`, `MetricCard`, `Dialog`, `AlertDialog`, `Popover`, `SelectContent`, `Toast` |
| `--radius-2xl` | `rounded-2xl` | `16px` | Panel kartu autentikasi Login |
| `9999px` | `rounded-full` | Pill | `Button`, `Badge`, `StatusBadge`, `TabsList`/`TabsTrigger`, `Avatar`, `Progress` |

---

## 6. Dimensi Komponen Inti (Terkunci)

### Control Heights (Kelipatan 4px)

Semua kontrol yang duduk sejajar dalam satu baris toolbar atau form menggunakan tinggi yang **identik**:

| Ukuran | Tinggi | Komponen |
| :--- | :--- | :--- |
| `xs` | `28px` (`h-7`) | `Button size="xs"` / `icon-xs` (aksi mikro dalam input) |
| `sm` | `32px` (`h-8`) | `Button size="sm"` / `icon-sm`, `SelectTrigger size="sm"` (aksi baris tabel & toolbar padat) |
| `default` | `36px` (`h-9`) | **Standar kerja utama**: `Button`, `Input`, `InputGroup`, `SelectTrigger`, `DatePicker`, `CurrencyInput`, `TabsList` |
| `lg` | `40px` (`h-10`) | `Button size="lg"`, `SidebarMenuButton`, input halaman Login |
| `xl` | `48px` (`h-12`) | `Button size="xl"` (CTA utama Login & tombol aksi persetujuan mobile) |

### Sidebar (`Sidebar.tsx` & `ui/sidebar.tsx`)

- **Lebar expanded**: `17rem` (`272px` = `34 × 8px`).
- **Lebar collapsed (icon rail)**: `4rem` (`64px` = `8 × 8px`).
- **Lebar mobile sheet**: `18rem` (`288px` = `36 × 8px`).
- **Header**: `h-16` (`64px`), sejajar presisi 1:1 dengan Topbar `h-16`.
- **Group**: jarak antar grup `gap-4` (`16px`), padding grup `px-3`, label grup `h-8 px-3 text-xs font-semibold uppercase tracking-wide`.
- **Menu Item**: tinggi `h-10` (`40px`), radius `rounded-lg` (`8px`), padding `px-3`, jarak ikon ke teks `gap-3` (`12px`), ikon Hugeicons `size-5` (`20px`), teks `15px` (`--text-nav`), mode collapsed `size-10` terpusat.

### Table & DataTable (`table.tsx` & `DataTable.tsx`)

- **Header (`TableHead`)**: latar `bg-muted/35`, tinggi `h-10` (`40px`), padding `px-4` (`first:pl-(--card-padding) last:pr-(--card-padding)`), teks `text-xs font-semibold uppercase tracking-wide text-muted-foreground`.
- **Baris (`TableRow` & `TableCell`)**: garis pemisah `border-b border-border/75`, padding sel `px-4 py-3` (`first:pl-(--card-padding) last:pr-(--card-padding)`), teks `text-sm`, hover `hover:bg-muted/35` (baris klik `hover:bg-accent/55`).
- **Kolom numerik**: selalu rata kanan (`text-right tabular-nums`).

### Form & Dialog (`field.tsx`, `dialog.tsx`, `alert-dialog.tsx`)

- **Form rhythm**: `FieldGroup` `gap-4` (`16px`), `Field` `gap-2` (`8px`), antar seksi form `gap-6` (`24px`).
- **Dialog / AlertDialog**: `p-6 gap-6 rounded-xl`, tombol tutup `top-4 right-4`, footer `-mx-6 -mb-6 px-6 py-4 border-t border-border/80 bg-muted/25`.

### Badge & Status (`badge.tsx`, `StatusBadge.tsx`)

- Bentuk pil datar (`rounded-full border h-6 px-2.5 text-xs font-medium`).
- Gunakan `StatusBadge` untuk seluruh status dokumen (`PO`, `PR`, `PO Pelanggan`, `SO`, `DO`, `Invoice`, `Return`) dan `DueDateBadge` untuk bucket aging agar pemetaan warna semantik seragam.
