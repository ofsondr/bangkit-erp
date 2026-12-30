# Bangkit ERP Design System

Dokumentasi standar visual, token semantik, tipografi konten 14px, ritme spacing 4/8, radius konsentris, hairline ring, state komponen, pola komponen inti, keselarasan ikon, dan aturan anti-jeglek untuk frontend **Bangkit ERP** (`Vite + React + TypeScript + Tailwind CSS v4 + Base UI / shadcn + Hugeicons`).

> **Sumber Inspirasi & Batas Identitas:** Sistem ini mengadopsi **disiplin rekayasa design system Cloudflare Kumo** (tangga permukaan semantik, batas *hairline ring*, radius konsentris matematis, tipografi konten 14px ber-*line-box* piksel bulat, *optical icon padding*, dan *zero layout-shift*). **Warna Cloudflare/oranye tidak disalin sama sekali**; seluruh identitas merek tetap menggunakan **Bangkit Navy (`#0f2557`)** beserta skala cool-slate korporat.

Seluruh nilai di dokumen ini **terkunci** pada `frontend/src/index.css` dan komponen primitif di `frontend/src/components/ui/` serta `frontend/src/components/layout/`. Dilarang menambah ukuran font arbitrer (`text-[11px]`, `text-[1.625rem]`), tracking arbitrer (`tracking-[-0.025em]`), kelas warna mentah Tailwind (`bg-gray-100`, `text-red-500`), atau spacing di luar grid 4/8 (`gap-3.5`, `gap-5`, `gap-7`, `p-3.5`, `p-5`, `px-7`).

---

## 1. Prinsip Inti

1. **Disiplin Permukaan Datar & Hairline Ring**
   - Pisahkan hirarki visual lewat **tangga permukaan semantik** (`background → elevated → card → recessed → popover`) dan **hairline ring 1px** (`ring-1 ring-line`, `border-hairline`) dengan bayangan tepi ultra-tipis (`--shadow-edge`).
   - Dilarang memakai drop shadow berat (`shadow-lg/xl/2xl`), `backdrop-blur`, gradasi dekoratif, atau warna oranye merek lain.
2. **Konten 14px & Line-Box Piksel Bulat**
   - Ukuran konten utama terkunci di **14px (`0.875rem`)**.
   - Semua kontrol 1 baris (`Button`, `Input`, `SelectTrigger`, `TabsTrigger`, `SidebarMenuButton`) memakai *line-box* piksel bulat (`leading-5` = `20px` pada `h-9`/`h-10`, `leading-4` = `16px` pada `h-8`/`h-7`/`Badge`) agar posisi vertikal teks tidak pernah meleset setengah piksel antar baris atau layar.
3. **Radius Konsentris Matematis**
   - Elemen di dalam kontainer mengikuti rumus `R_outer = R_inner + padding` atau turun satu tangga tegas (`16px → 12px → 8px → 6px → 4px`).
   - **Siluet aksi vs status dipisah tegas:** tombol aksi memakai kotak bersudut (`rounded-lg` / `8px`) sejajar dengan `Input` dan `Select`, sedangkan `Badge` / `StatusBadge` / `Avatar` / `Switch` memakai pil penuh (`rounded-full`).
4. **Zero Layout-Shift (Anti-Jeglek)**
   - Tidak ada pergeseran lebar, tinggi, atau posisi elemen saat hover, klik, fokus keyboard, loading, buka dialog, atau ganti halaman.
5. **Satu Sumber Token Semantik**
   - Semua warna, termasuk mode terang dan gelap, wajib berasal dari token semantik di `frontend/src/index.css`. Seluruh angka keuangan, kuantitas, dan persentase wajib menggunakan `tabular-nums`.

---

## 2. Identitas, Logo & Ikon

- **Ikon resmi**: Seluruh ikon UI wajib menggunakan **Hugeicons** (`@hugeicons/react` + `@hugeicons/core-free-icons`) melalui wrapper terpusat `frontend/src/components/icons.tsx` (`strokeWidth = 1.75` default). Dilarang mengimpor `lucide-react` atau `reicon-react`.
- **Logo resmi**: Ikon geometris lapisan bertumpuk berbasis **Hugeicons (`Layers01Icon`)** dalam warna Bangkit navy (`--primary`), melambangkan sistem ERP terintegrasi multi-PT/multi-unit.
- **Lokasi aset**:
  - Komponen React: `BrandMark` & `Brand` di `frontend/src/components/layout/Brand.tsx`
  - Aset cetak/dokumen (PO, PO Pelanggan & SO fallback): `frontend/src/assets/bangkit-brand.svg`
  - Favicon adaptif (light/dark): `frontend/public/favicon.svg`
- **Aturan pemakaian**:
  - Sidebar terbuka: `<Brand collapseWithSidebar compact />` (`Layers` `size-5` dalam kotak `size-8 rounded-lg` + wordmark `Bangkit ERP`).
  - Sidebar diciutkan (*collapsed*): tampilkan hanya `<BrandMark />` terpusat.
  - Halaman login: layout satu kolom terpusat yang tenang (`<Brand />` + kartu masuk `max-w-md rounded-2xl ring-1 ring-line`).
  - Kop dokumen cetak PO/SO: gunakan logo custom PT jika tersedia, fallback ke `bangkit-brand.svg`.

---

## 3. Token Semantik (`frontend/src/index.css`)

### A. Tangga Permukaan (*Surface Ladder*)

| Token CSS | Utility Tailwind | Light | Dark | Pemakaian |
| :--- | :--- | :--- | :--- | :--- |
| `--background` | `bg-background` | `#f7f9fc` | `#0a101d` | Kanvas halaman utama |
| `--elevated` | `bg-elevated` | `#fbfcfe` | `#0f1729` | Header kartu/tabel, footer bar, sidebar |
| `--recessed` | `bg-recessed` | `#eef2f7` | `#131d33` | Track segmented tabs, sub-card inset, input disabled |
| `--card` | `bg-card` | `#ffffff` | `#141f35` | Kartu utama, tabel, topbar, panel konten |
| `--control` | `bg-control` | `#ffffff` | `#10192b` | Permukaan `Input`, `Textarea`, `SelectTrigger`, `DatePicker`, `Button outline` |
| `--tint` | `bg-tint` | `#edf2f8` | `#1b2945` | State hover halus pada tombol, baris tabel, item dropdown |
| `--popover` | `bg-popover` | `#ffffff` | `#182540` | Overlay melayang: `Dialog`, `AlertDialog`, `Popover`, `SelectContent`, `Toast` |

### B. Hirarki Teks (*Ink Ladder*)

| Token CSS | Utility Tailwind | Light | Dark | Pemakaian |
| :--- | :--- | :--- | :--- | :--- |
| `--ink-strong` | `text-ink-strong` | `#091124` | `#f8fafc` | Judul halaman/kartu/dialog, angka KPI, teks aktif |
| `--foreground` | `text-foreground` | `#0f172a` | `#eef2f8` | Teks isi utama 14px, sel tabel, nilai input |
| `--muted-foreground` | `text-muted-foreground` | `#475569` | `#99acc7` | Deskripsi, metadata, header tabel, helper text |
| `--ink-placeholder` | `placeholder:text-ink-placeholder` | `#64748b` | `#6f83a3` | Placeholder kontrol input & select |
| `--ink-inactive` | `text-ink-inactive` | `#94a3b8` | `#526685` | Teks kontrol nonaktif (*disabled*) |
| `--ink-inverse` | `text-ink-inverse` | `#ffffff` | `#091124` | Teks di atas tooltip/permukaan kontras tinggi |

### C. Hairline, Ring & Elevasi

| Token CSS | Utility Tailwind | Light | Dark | Pemakaian |
| :--- | :--- | :--- | :--- | :--- |
| `--hairline` | `border-hairline` / `ring-hairline` | `rgb(15 23 42 / 0.08)` | `rgb(226 232 240 / 0.09)` | Garis baris tabel, divider internal, track tab, footer border |
| `--line` | `border-line` / `ring-line` | `rgb(15 23 42 / 0.12)` | `rgb(226 232 240 / 0.14)` | Kontur 1px `Card`, `MetricCard`, `Dialog`, `Popover`, `SelectContent`, `Badge outline` |
| `--line-control` | `ring-line-control` | `rgb(15 23 42 / 0.18)` | `rgb(226 232 240 / 0.21)` | Kontur 1px inset pada `Input`, `SelectTrigger`, `Textarea`, `Button outline`, `Checkbox` |
| `--line-control-hover` | `hover:ring-line-control-hover` | `rgb(15 23 42 / 0.28)` | `rgb(226 232 240 / 0.34)` | Peningkatan kontras kontur kontrol saat hover |
| `--ring` | `ring-ring` / `outline-ring` | `#0f2557` | `#8fb2ff` | Focus ring aksesibilitas (Bangkit Navy) |
| `--shadow-edge` | `shadow-(--shadow-edge)` | `0 1px 2px rgb(15 23 42 / 0.05)` | `0 1px 2px rgb(0 0 0 / 0.32)` | Elevasi mikro 1px pada kartu & kontrol |
| `--shadow-overlay` | `shadow-(--shadow-overlay)` | Soft 10px/26px | Soft 12px/30px | Khusus overlay melayang (`Dialog`, `Popover`, `SelectContent`, `Toast`) |

### D. Identitas Bangkit Navy & Status Semantik

| Kelompok | Light (Primary / Surface / Border / Ink) | Dark (Primary / Surface / Border / Ink) | Pemakaian |
| :--- | :--- | :--- | :--- |
| **Brand (Bangkit Navy)** | `#0f2557` / `#eaf0f8` / `#091738` / `#ffffff` | `#8fb2ff` / `#1b2b4a` / `#b8d0ff` / `#091636` | CTA utama, fokus aktif, sidebar aktif, identitas Bangkit |
| **Info** | `#1d4ed8` / `#eff6ff` / `#bfdbfe` / `#1e40af` | `#60a5fa` / `#132645` / `#1e3f73` / `#93c5fd` | Informasi sistem, catatan netral-aktif |
| **Success** | `#059669` / `#ecfdf5` / `#a7f3d0` / `#065f46` | `#34d399` / `#102e20` / `#1c5338` / `#86efac` | Lunas (`PAID`), disetujui (`APPROVED`), diterima (`RECEIVED`), > 7 hari |
| **Warning** | `#b45309` / `#fffbeb` / `#fde68a` / `#92400e` | `#fbbf24` / `#35250e` / `#664718` / `#fcd34d` | Jatuh tempo <= 7 hari, menunggu persetujuan, parsial, peringatan (amber akuntansi, bukan oranye brand) |
| **Destructive** | `#dc2626` / `#fef2f2` / `#fecaca` / `#991b1b` | `#ef4444` / `#3a161c` / `#70242c` / `#fca5a5` | Lewat jatuh tempo, ditolak/batal/retur, galat validasi, hapus |
| **Intercompany** | `#4338ca` / `#eef2ff` / `#c7d2fe` / `#3730a3` | `#818cf8` / `#1c214a` / `#3730a3` / `#c7d2fe` | Transaksi & pihak internal antar-PT Bangkit Corp |

---

## 4. Tipografi Standar Konten 14px (Terkunci)

- **Font utama**: `Inter Variable` (`@fontsource-variable/inter/standard.css`, `font-optical-sizing: auto`, OpenType `cv02`, `cv03`, `cv04`, `cv11`).
- **Keseragaman keluarga font**: Seluruh UI, judul kartu, nomor PO/SO/DO/Invoice, SKU, NPWP, kode akun, badge, tabel, dan tooltip grafik **terkunci pada `Inter Variable` + `tabular-nums`** agar tidak ada percampuran visual dengan font monospace sistem (`Consolas`/`Courier New`). Token `--font-mono` hanya dicadangkan untuk blok kode teknis murni.
- **Default `body`**: `font-size: var(--text-content)` (**`14px`** / `0.875rem`) dengan `line-height: 1.5` (`21px`).
- **Kontrol satu baris**: memakai `text-sm leading-5` (**`14px / 20px`**) agar jarak vertikal di dalam `h-9` (`36px`) tepat `8px` atas & `8px` bawah (piksel bulat, bebas pembulatan sub-piksel).
- **Angka & Keuangan**: `tabular-nums` aktif otomatis pada `table`, `input[type="number"]`, `.recharts-wrapper`, `MetricCard`, dan semua tampilan Rupiah.

| Peran | Kelas Standar (Terkunci) | Ukuran / Line-Height | Tracking | Pemakaian |
| :--- | :--- | :--- | :--- | :--- |
| **Display / Hero KPI** | `text-3xl font-semibold leading-tight tracking-tight tabular-nums` | `30px` / `37.5px` | `tracking-tight` | Total headline AP/AR Aging |
| **Judul Halaman (`h1`)** | `text-2xl font-semibold leading-snug tracking-tight text-ink-strong` | `24px` / `33px` | `tracking-tight` | Judul halaman di `AppShell`, judul kartu Login |
| **Nilai KPI (`MetricCard`)** | `text-2xl font-semibold leading-none tracking-tight tabular-nums` (compact: `text-lg leading-snug`) | `24px` (`18px` compact) | `tracking-tight` | Kartu ringkasan KPI |
| **Judul Dialog & Total Akhir** | `text-lg font-semibold leading-6 tracking-tight text-ink-strong` | `18px` / `24px` | `tracking-tight` | `DialogTitle`, `AlertDialogTitle`, Grand Total footer |
| **Judul Kartu (`CardTitle`)** | `text-base font-semibold leading-snug tracking-tight text-ink-strong` | `16px` / `22px` | `tracking-tight` | `CardTitle`, judul sub-bagian, `SheetTitle` |
| **Konten, Tabel, Kontrol, Nav** | `text-sm leading-5` (`leading-normal` untuk paragraf multi-baris; `font-medium` untuk label/tombol/nav) | `14px` / `20px` (`21px` prose) | `normal` | Sel tabel, `Input`, `Select`, `Button`, `TabsTrigger`, `SidebarMenuButton`, `FieldLabel`, `Alert` |
| **Caption, Helper, Badge, Error** | `text-xs leading-4` (`font-medium` untuk badge/error) | `12px` / `16px` | `normal` | `Badge`, `Button sm/xs`, `FieldDescription`, `FieldError`, tooltip, timestamp, footer |
| **Overline & Header Tabel** | `text-xs leading-4 font-semibold uppercase tracking-wide text-muted-foreground` | `12px` / `16px` | `tracking-wide` | `TableHead`, `SidebarGroupLabel`, label seksi dokumen |

---

## 5. Spacing Grid 4/8, Page Container & Radius Konsentris

### Grid Spacing 4/8

| Token Tailwind | Nilai | Peran Standar |
| :--- | :--- | :--- |
| `gap-1` / `p-1` | `4px` | Inset `TabsList` & `SelectGroup`, jarak antar item sidebar, jarak micro-label |
| `gap-2` / `p-2` | `8px` | Jarak `FieldLabel` ke kontrol, tombol toolbar, badge berderet |
| `gap-3` / `p-3` | `12px` | Padding vertikal sel tabel (`py-3`), jarak ikon ke teks sidebar/alert, kolom form padat |
| `gap-4` / `p-4` | `16px` | `--card-padding` mobile, grid KPI (`MetricCard`), `FieldGroup`, `CardHeader`/`CardFooter` (`py-4`), sub-card inset |
| `gap-6` / `p-6` | `24px` | `--card-padding` desktop (`sm:`), jarak antar seksi halaman, `DialogContent`/`AlertDialogContent` (`p-6 gap-6`) |
| `gap-8` / `p-8` | `32px` | `--workspace-gutter` desktop (`lg:`), padding vertikal halaman desktop (`sm:py-8`) |

### Page Container & Shell (`AppShell.tsx`)

- **Max width**: `--page-max-width: 80rem` (`max-w-7xl`, `1280px`), terpusat dengan `mx-auto w-full`.
- **Horizontal gutter (`--workspace-gutter`)**: `16px` (mobile) → `24px` (`sm:`) → `32px` (`lg:`). Seragam di Topbar, konten `<section>`, dan `<footer>`.
- **Topbar**: `sticky top-0 z-10 h-16` (`64px`), `border-b border-hairline bg-card`.
- **Footer**: `mt-auto border-t border-hairline bg-elevated`, menempel di dasar viewport pada halaman pendek maupun panjang.

### Skala Radius Konsentris (Rumus: `R_outer = R_inner + padding`)

| Kontainer Luar | Radius Luar | Padding Dalam | Elemen Dalam | Radius Dalam | Cek Rumus |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SelectContent` | `12px` (`rounded-xl`) | `4px` (`p-1`) | `SelectItem` | `8px` (`rounded-lg`) | `12 - 4 = 8px` |
| `TabsList` | `12px` (`rounded-xl`) | `4px` (`p-1`) | `TabsTrigger` | `8px` (`rounded-lg`) | `12 - 4 = 8px` |
| `InputGroup` | `8px` (`rounded-lg`) | `4px` inset | `InputGroupButton` | `4px` (`rounded-xs`) | `8 - 4 = 4px` |
| `Card` / `Dialog` / `Popover` | `12px` (`rounded-xl`) | `16–24px` | Inset sub-card, `Alert`, `Input`, `Button` | `8px` (`rounded-lg`) | Tangga `12 → 8px` |
| `Calendar` dalam `Popover` | `12px` (`rounded-xl`) | `12px` (`p-3`) | Sel tanggal (`--cell-radius`) | `6px` (`rounded-sm`) | Tangga `12 → 6px` |
| Kartu `Login` | `16px` (`rounded-2xl`) | `24–32px` | `Input`, `Button` | `8px` (`rounded-lg`) | Tangga `16 → 8px` |
| `Badge` / `StatusBadge` / `Switch` | `9999px` (`rounded-full`) | — | Titik status `size-1.5` / thumb | `9999px` (`rounded-full`) | Lingkaran konsentris |

---

## 6. Matriks State Komponen (6 State Wajib)

| State | Aturan Visual | Pantangan |
| :--- | :--- | :--- |
| **Default** | Permukaan tenang (`bg-control`/`bg-card`) + `ring-1 ring-inset` (`ring-line-control` atau `ring-line`) + `shadow-(--shadow-edge)`. | Jangan pakai border 2px saat diam. |
| **Hover** | `Button outline/ghost` → `bg-tint`; `Input/Select` → `ring-line-control-hover`; `TableRow` → `bg-tint/70`; transisi `150ms`. | Jangan ubah `font-weight` atau ukuran elemen. |
| **Focus-Visible** | Tombol/checkbox/switch/tab/sidebar: `outline-2 outline-offset-2 outline-ring`. Input/select/textarea: `ring-2 ring-inset ring-ring` + soft halo `0 0 0 3px`. | Jangan pernah hilangkan indikator fokus keyboard. |
| **Active / Pressed** | Gelapkan warna permukaan saja (`active:bg-primary-active`, `active:bg-recessed`). | **DILARANG** `active:scale-*` atau `active:translate-y-*`. |
| **Selected / Open** | `TabsTrigger` aktif naik ke `bg-card ring-1 ring-line shadow-(--shadow-edge)`; `SidebarMenuButton` aktif ke `bg-sidebar-primary text-sidebar-primary-foreground`; `MetricCard` aktif ke `bg-secondary/45 ring-primary`. | Tetap gunakan `font-medium` (jangan ubah bobot font). |
| **Disabled & Loading** | `disabled:cursor-not-allowed`; input disabled memakai `bg-recessed text-ink-inactive ring-hairline`; `Button loading` menahan lebar asli dengan konten `invisible` + spinner terpusat. | Jangan biarkan tombol menyusut/melebar saat loading. |

---

## 7. Pola Komponen Inti

### Control Heights (Terkunci Kelipatan 4px)

| Ukuran | Tinggi | Radius | Line-Box | Komponen |
| :--- | :--- | :--- | :--- | :--- |
| `xs` | `28px` (`h-7`) | `6px` (`rounded-sm`) | `12px / 16px` | `Button size="xs" / "icon-xs"` |
| `sm` | `32px` (`h-8`) | `6px` (`rounded-sm`) | `12px / 16px` | `Button size="sm" / "icon-sm"`, `SelectTrigger size="sm"`, aksi baris tabel |
| `default` | `36px` (`h-9`) | `8px` (`rounded-lg`) | `14px / 20px` | **Standar kerja utama:** `Button`, `Input`, `InputGroup`, `SelectTrigger`, `DatePicker`, `CurrencyInput`, `TabsList`, `SidebarMenuButton` |
| `lg` | `40px` (`h-10`) | `8px` (`rounded-lg`) | `14px / 20px` | `Button size="lg"`, input halaman Login |
| `xl` | `48px` (`h-12`) | `8px` (`rounded-lg`) | `14px / 20px` | `Button size="xl"` (CTA utama / persetujuan mobile) |

### Table & DataTable (`table.tsx`, `DataTable.tsx`)

- **Header (`TableHeader` & `TableHead`)**: latar `bg-elevated`, garis bawah `border-b border-line`, tinggi `h-10` (`40px`, atau `h-8` saat `compact`), mendukung `sticky` untuk tabel ber-scroll, teks `text-xs leading-4 font-semibold uppercase tracking-wide text-muted-foreground`.
- **Baris (`TableRow` & `TableCell`)**: garis pemisah `border-b border-hairline`, padding `px-4 py-3` (`first:pl-(--card-padding) last:pr-(--card-padding)`), teks `text-sm leading-5`, hover `hover:bg-tint/70`, baris dapat diklik `hover:bg-accent/55`, baris terpilih `data-[state=selected]:bg-accent/70`.
- **Footer (`TableFooter`)**: `border-t border-line bg-elevated font-medium tabular-nums`.
- **Angka & Rupiah**: selalu rata kanan (`text-right tabular-nums`).

### Form & Field (`field.tsx`, `input.tsx`, `select.tsx`, `textarea.tsx`, `checkbox.tsx`, `switch.tsx`)

- **Ritme**: `FieldSet` `gap-6` (`24px`), `FieldGroup` `gap-4` (`16px`), `Field` `gap-2` (`8px`).
- **Label**: `FieldLabel` memakai `text-sm leading-5 font-medium text-ink-strong`; sediakan prop `showOptional` untuk menandai kolom opsional dengan teks `(opsional)` halus.
- **Kontrol**: seluruh kontrol input memakai `border-0 bg-control ring-1 ring-inset ring-line-control shadow-(--shadow-edge)` sehingga tidak ada pergeseran kotak saat fokus atau validasi gagal (`aria-invalid:ring-destructive`).
- **Pesan**: `FieldDescription` `text-xs leading-4 text-muted-foreground`, `FieldError` `text-xs leading-4 font-medium text-destructive-ink`.

### Dialog, AlertDialog, Sheet & Popover (`dialog.tsx`, `alert-dialog.tsx`, `sheet.tsx`, `popover.tsx`)

- **Permukaan overlay**: `rounded-xl border-0 bg-popover ring-1 ring-line shadow-(--shadow-overlay)` dengan animasi fade halus `duration-100` (tanpa scale/bounce).
- **Backdrop**: `bg-ink-strong/35 dark:bg-black/55` (datar, tanpa `backdrop-blur`).
- **Anatomi Dialog**: `p-6 gap-6`, `DialogHeader` memiliki `pr-8` agar judul tidak bertabrakan dengan tombol tutup `size="icon-sm"` di `top-4 right-4`, dan `DialogFooter` / `AlertDialogFooter` memakai `-mx-6 -mb-6 rounded-b-xl border-t border-hairline bg-elevated px-6 py-4`.

### Sidebar (`Sidebar.tsx`, `ui/sidebar.tsx`)

- **Lebar**: expanded `17rem` (`272px`), collapsed icon rail `4rem` (`64px`), mobile sheet `18rem` (`288px`).
- **Permukaan**: `bg-sidebar` (`#fbfcfe` light / `#0d1526` dark) dengan pemisah `border-sidebar-border`.
- **Header**: `h-16` (`64px`), sejajar 1:1 dengan Topbar.
- **Item menu**: tinggi `h-9` (`36px`), radius `rounded-lg` (`8px`), padding `px-3`, jarak ikon-teks `gap-3` (`12px`), ikon Hugeicons `size-4` (`16px`), teks `14px / 20px` (`--text-nav`), mode collapsed `size-9` terpusat dengan tooltip kanan.

### Badge & StatusBadge (`badge.tsx`, `StatusBadge.tsx`, `VatBadge.tsx`)

- **Bentuk**: pil datar `h-6 rounded-full px-2.5 text-xs leading-4 font-medium ring-1 ring-inset`.
- **Dua tampilan (*appearance*)**:
  - `appearance="filled"` (default): latar tint semantik + ring semantik + teks kontras tinggi. Varian: `default`, `secondary`, `info`, `success`, `warning`, `destructive`, `intercompany`, `outline`, `ghost`, `link`.
  - `appearance="dot"`: latar `bg-card ring-line` bersih dengan titik status bulat `size-1.5` berwarna semantik — ideal untuk tabel padat yang butuh indikator tenang.
- Gunakan `StatusBadge` untuk status dokumen ERP dan `DueDateBadge` untuk bucket umur piutang/utang.

### Alert & Banner (`alert.tsx`, `feedback.tsx`)

- **Permukaan**: `border-0 ring-1 ring-inset rounded-lg` dengan 5 varian semantik: `default`, `info`, `success`, `warning`, `destructive`.
- **Ukuran**: `size="default"` (`px-4 py-3 text-sm leading-5`) untuk halaman/kartu dan `size="sm"` (`px-3 py-2 text-xs leading-4`) untuk ruang sempit/dialog.
- **Penyelarasan ikon**: grid `grid-cols-[16px_1fr] gap-x-3 items-start` dengan `[&>svg]:mt-0.5 [&>svg]:size-4` agar ikon 16px tepat di tengah baris pertama teks 20px (`(20 - 16) / 2 = 2px`).

---

## 8. Disiplin Penyelarasan Ikon (*Icon Alignment*)

1. **Satu keluarga & ketebalan garis**: hanya Hugeicons lewat `frontend/src/components/icons.tsx` (`strokeWidth={1.75}`, kecuali tanda centang mikro `Checkbox` `strokeWidth={2.25}`).
2. **Skala ukuran ikon terkunci**:
   - `size-3` (`12px`): di dalam `Badge`, `Button size="xs"`, `Checkbox`.
   - `size-3.5` (`14px`): di dalam `Button size="sm"`, `InfoTooltip`, `BreadcrumbSeparator`.
   - `size-4` (`16px`): standar utama di `Button default/lg`, `InputGroup`, `SelectTrigger`, `SidebarMenuButton`, `Alert`, `Toast`.
   - `size-5` (`20px`): `BrandMark`, `EmptyMedia`.
3. **Optical Padding Trim**: ikon memiliki ruang kosong internal di dalam `viewBox`, sehingga sisi yang memiliki ikon (`data-icon="inline-start"` atau `data-icon="inline-end"`) otomatis memangkas padding horizontal pada `Button` dan `Badge` agar seimbang secara optis dengan sisi teks.
4. **Aksesibilitas**: ikon dekoratif di samping label teks wajib diberi `aria-hidden`; tombol khusus ikon (*icon-only*) wajib memiliki `aria-label`.

---

## 9. Checklist Anti-Jeglek (*Zero Layout-Shift*)

- [x] `html { scrollbar-gutter: stable; }` aktif global.
- [x] Seluruh kontrol memakai `ring-1 ring-inset` (bukan border yang berubah ketebalan saat fokus/invalid).
- [x] Fokus keyboard memakai `outline-2 outline-offset-2` atau `ring-inset` + `box-shadow` halo (tidak mengubah box model).
- [x] Seluruh kontrol 1 baris memakai *line-box* piksel bulat (`leading-5` / `leading-4`).
- [x] Bobot font (`font-medium`) konsisten di seluruh state idle, hover, active, dan selected.
- [x] Tidak ada `active:scale-*`, `active:translate-y-*`, atau animasi zoom pada overlay.
- [x] `Button loading` menahan lebar label asli dengan placeholder `invisible`.
- [x] Semua angka, tabel, KPI, pagination, dan chart memakai `tabular-nums`.
- [x] `prefers-reduced-motion: reduce` menonaktifkan animasi & transisi.

---

## 10. Pola Loading, Skeleton, Spinner & Lazy Loading

1. **Skeleton & SkeletonLine (`ui/skeleton.tsx`)**:
   - Memakai permukaan `bg-recessed` + `rounded-sm` (konsentris di dalam `Card rounded-xl`) dengan `motion-safe:animate-pulse`.
   - Tinggi skeleton wajib mengikuti *line-box* elemen aslinya (`h-5` untuk sel tabel `DataTable`, `h-6` untuk nilai `MetricCard` & bucket aging, `h-9` untuk headline total) agar *zero layout-shift*.
2. **Spinner (`ui/spinner.tsx`) & Button Loading**:
   - Satu komponen `<Spinner size="xs" | "sm" | "default" | "lg" />` berbasis Hugeicons `Loader`.
   - Seluruh tombol aksi asinkron wajib memakai prop `<Button loading={isPending}>` (bukan swap ikon manual yang mengubah lebar tombol).
3. **MetricCard Loading & WorkspaceLoading**:
   - `MetricCard` menyediakan prop `loading?: boolean` agar semua KPI menampilkan skeleton presisi (dilarang menampilkan `"—"` atau angka `0` sementara saat `isPending`).
   - `WorkspaceLoading` menyediakan varian layout `table | dashboard | detail | form | chart | guide | dialog` yang memadukan `<Spinner size="sm" />` + kerangka halaman sesuai target.
4. **Lazy Loading & Code Splitting**:
   - Seluruh halaman utama di `Workspace.tsx`, 6 tab `MasterDataPage`, grafik berat Recharts (`ExecutiveCharts`, `ArAgingChart`), formulir & detail dokumen (`OrderForm`, `OrderDetail`, `RequestDetail`, `SalesOrderForm`, `SalesOrderDetail`, `CustomerPurchaseOrderForm`, `CustomerPurchaseOrderDetail`), serta dialog berat (`StockTransferDialog`, `ConvertIntercompanyPoDialog`, `CreatePaymentReceiptDialog`) wajib dimuat dengan `React.lazy` + `<Suspense>`.
   - Aset gambar kop dokumen (`<img>`) wajib memakai `loading="lazy" decoding="async"` dan permukaan `bg-card ring-1 ring-hairline ring-inset` (bukan `bg-white`).
