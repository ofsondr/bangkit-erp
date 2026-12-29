# Bangkit One

ERP poultry multi-PT untuk Bangkit Corp. Aplikasi ERP internal tersedia di `/`. API Laravel menggunakan prefiks `/api/v1` (termasuk endpoint publik `POST /api/v1/leads`).

## Docker Compose

Compose memakai MySQL yang dikonfigurasi di `backend/.env`. Isi `APP_KEY` dan pastikan alamat MySQL dapat dijangkau dari container backend. Jika server MySQL berjalan di host Docker dan konfigurasi lama menunjuk ke loopback, gunakan `DB_HOST=host.docker.internal` dengan MySQL yang menerima koneksi dari jaringan Docker.

```sh
docker compose config --quiet
docker compose build
docker compose run --rm backend php artisan migrate:status
docker compose run --rm backend php artisan migrate
docker compose up -d --wait
```

Pada database kosong, `migrate:status` melaporkan bahwa tabel migrasi belum ada. Aplikasi dapat dibuka di `http://localhost:8088`. Set `BANGKIT_ONE_PORT` jika port tersebut sudah dipakai. Nginx meneruskan `/api/` ke Laravel sehingga SPA dan sesi memakai origin yang sama. Lampiran privat disimpan di volume `backend-storage`. Migrasi dijalankan sebagai langkah tersendiri.

### Data demo lokal

Jalankan seeder ini di database demo lokal yang belum punya Business Unit.

```sh
docker compose run --rm backend php artisan db:seed --class=DemoSeeder
```

Seeder meminta kata sandi demo dan membuat 4 entitas PT (`PT Bangkit Setia Sentosa Primatama` / `BSSP`, `PT Gemilang Setia Sejahtera` / `GSS`, `PT Mustika Mitra Mandiri` / `MMM`, dan `PT Bangkit Mitra Unggas` / `BMU`) beserta akun `bssp@bangkit.example`, `gss@bangkit.example`, `mmm@bangkit.example`, `bmu@bangkit.example`, akun approver masing-masing (`approver.bssp@bangkit.example`, dst.), `finance@bangkit.example`, dan `owner@bangkit.example`. Nomor PO di seeder adalah contoh. Sebelum memasukkan transaksi riil, isi profil legal, format nomor, dan saldo sequence tiap PT sesuai cut-off. Set `business_units.po_approval_steps` untuk menentukan jumlah persetujuan dari aktor berbeda. Nilai awalnya satu dan disalin saat draf PO dibuat.

### Verifikasi lokal

```sh
(cd backend && php artisan test && ./vendor/bin/pint --test)
(cd frontend && npm run lint && npx tsc --noEmit && npm run build)
```

Lihat [rencana arsitektur](architecture_project_plan.md) dan [ERD](database_schema_erd_b_one.md) untuk batas POC.

Jika registry npm sedang tidak terjangkau dan dependensi frontend sudah terpasang, gunakan hasil build lokal untuk membuat image Nginx.

```sh
(cd frontend && npm run build)
BANGKIT_FRONTEND_SOURCE=prebuilt docker compose build
```

Untuk mengisi transaksi contoh setelah akun demo tersedia, jalankan seeder ini di database lokal.

```sh
docker compose exec -T backend php artisan db:seed --class=DemoTransactionsSeeder --no-interaction
```

Data contoh mencakup PR yang sudah dikonversi maupun PR `APPROVED` siap konversi, sembilan PO lintas 4 PT (termasuk PO intercompany dari PT Bangkit Mitra Unggas ke PT Bangkit Setia Sentosa Primatama, PT Gemilang Setia Sejahtera, dan PT Mustika Mitra Mandiri), penerimaan penuh dan parsial, pembayaran parsial dan lunas, arsip PO legacy, serta contoh inquiry Leads dari Company Profile. Jatuh tempo dihitung relatif terhadap tanggal seeding agar empat kelompok umur utang vendor eksternal terisi. Menjalankan ulang perintah tidak menduplikasi transaksi demo yang sudah tercatat.

### Akun lintas PT lokal

`LocalAccessSeeder` menyiapkan `owner@bangkit.example`, `superadmin@bangkit.example`, dan `admin@bangkit.example` untuk akses penuh lintas PT. Seeder meminta dua kata sandi melalui prompt, atau membaca `BANGKIT_OWNER_PASSWORD` untuk Owner dan Superadmin serta `BANGKIT_ADMIN_PASSWORD` untuk Admin. Seeder ini khusus environment `local` dan `testing`.

```sh
docker compose exec backend php artisan db:seed --class=LocalAccessSeeder
```
