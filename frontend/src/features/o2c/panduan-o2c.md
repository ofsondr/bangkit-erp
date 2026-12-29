# Panduan Order to Cash

## Akun demo dan PT aktif

1. Untuk latihan penjualan eksternal, masuk sebagai **bmu@bangkit.example** (Admin Unit PT Bangkit Mitra Unggas). Gunakan kata sandi yang ditentukan saat DemoSeeder dijalankan.
2. Untuk latihan antar-PT, siapkan **approver.bmu@bangkit.example** untuk persetujuan PO dan **bssp@bangkit.example** untuk penjualan dari PT Bangkit Setia Sentosa Primatama. Admin unit lain tersedia sebagai **gss@bangkit.example** dan **mmm@bangkit.example**.
3. Untuk penagihan dan penerimaan pembayaran, admin unit bisa melanjutkan sendiri atau menyerahkan nomor SO kepada **finance@bangkit.example**. Akun **owner@bangkit.example** dapat memantau piutang lintas unit dengan memilih PT satu per satu. Periksa **PT Aktif** di kanan atas sebelum mulai.

## Daftarkan pelanggan

1. Buka **Order to Cash → Pelanggan**. Cari nama pembeli di PT aktif agar pelanggan yang sama tidak terdaftar dua kali.
2. Klik **Pelanggan Baru**, isi **Nama pelanggan**, lalu klik **Tambah Pelanggan**. Untuk latihan, gunakan nama seperti *Katering Melati Demo*.
3. Pastikan nama tersebut muncul di daftar pelanggan eksternal. Untuk pembeli sesama PT grup, langsung ikuti bagian **Penjualan antar-PT**.

## Buat Sales Order

1. Buka **Order to Cash → Sales Order → Buat Sales Order**. Pilih pelanggan eksternal dan isi **Tanggal pesanan**.
2. Pilih item dan satuan yang sesuai. Contoh latihan: 10 kg produk dengan harga Rp30.000 per kg. Periksa jumlah, harga satuan, dan estimasi total sebelum menyimpan.
3. Klik **Buat Sales Order**. Catat nomor SO pada detail pesanan. Gunakan nomor ini untuk melacak pengiriman dan tagihan yang terkait.

## Catat pengiriman (DO)

1. Buka **Sales Order**, cari nomor SO, lalu buka detailnya. Klik **Catat Pengiriman (DO)**.
2. Isi **Tanggal pengiriman** sesuai waktu kirim, pada atau setelah tanggal SO. Klik **Catat Pengiriman**.
3. Buka **Pengiriman & Retur**, cari nomor SO dan periksa nomor DO. Jika seluruh kiriman dikembalikan sebelum ditagihkan, ikuti bagian **Retur sebelum invoice**.

## Terbitkan Invoice AR

1. Buka **Invoice AR → Terbitkan Invoice AR**. Pada **Pengiriman (belum ditagih)**, pilih DO yang sesuai dengan pengiriman.
2. Isi **Tanggal invoice** dan **Tanggal jatuh tempo** sesuai kesepakatan pembayaran. Cocokkan pelanggan dan nominal dengan SO.
3. Klik **Terbitkan Invoice AR**. Cari nomor invoice di **Invoice AR**, lalu cek tanggal jatuh tempo dan sisa tagihan yang perlu ditagih.

## Catat penerimaan pembayaran

1. Saat uang diterima, buka **Penerimaan Pembayaran → Catat Pembayaran**. Pilih nomor tagihan pada **Invoice AR terbuka**.
2. Isi **Tanggal pembayaran** dan **Nominal diterima (Rp)** sebesar pembayaran aktual. Untuk mencoba pembayaran sebagian, masukkan sebagian dari sisa tagihan, atau klik **Isi sisa tagihan** untuk pelunasan penuh.
3. Klik **Catat Pembayaran**. Cocokkan nomor bukti pembayaran (RC) dengan invoice. Setelah pembayaran berikutnya masuk, ulangi untuk invoice yang sama hingga sisa tagihan nol dan status berubah menjadi **Lunas**.

## Baca AR Aging

1. Buka **Keuangan → AR Aging** dan pilih PT penjual pada **PT Aktif**. Cari invoice yang belum lunas.
2. Baca sisa piutang menurut jatuh tempo: **Belum JT** untuk yang belum terlambat, lalu **1–30 hr**, **31–60 hr**, dan **>60 hr** keterlambatan. Prioritaskan penagihan dari invoice tertua.
3. Cocokkan sisa tagihan dengan total invoice dikurangi seluruh pembayaran. Setelah lunas, invoice otomatis keluar dari daftar piutang terbuka, sementara riwayatnya tetap dapat ditelusuri di **Penerimaan Pembayaran**.

## Retur sebelum invoice

1. Untuk mencoba alur ini, buat SO dan DO kedua. Gunakan pengiriman yang seluruhnya dikembalikan dan belum ditagihkan.
2. Buka **Pengiriman & Retur**, cari DO, lalu klik **Retur**. Isi **Tanggal retur** dan **Alasan retur** sesuai kejadian.
3. Periksa lagi nomor DO sebelum klik **Konfirmasi Retur**. Retur berlaku penuh untuk seluruh pengiriman dan menutup jalur penerbitan invoice untuk DO tersebut. Periksa nomor RT dan alasannya di tab **Retur Sebelum Invoice (RT)**.

## Penjualan antar-PT

1. Di PT BMU sebagai pembeli, buka **Pengadaan → Purchase Order**. Buat PO dengan vendor internal, misalnya PT BSSP. Isi item, jumlah, dan harga satuan, simpan lalu ajukan persetujuan. Masuk sebagai approver BMU dan setujui PO sesuai alur persetujuan unit.
2. Masuk sebagai admin PT penjual (BSSP pada contoh). Buka **Pengadaan → Inbox Intercompany**, cocokkan nomor PO BMU, lalu klik **Konversi ke SO**. Periksa tanggal dan klik **Konversi ke Sales Order**.
3. Buka **Order to Cash → Sales Order** di PT penjual. Periksa referensi PO, item, pajak, dan pelanggan intercompany BMU yang dibuat otomatis saat konversi. Satu PO hanya dapat dikonversi sekali.
4. Dari SO hasil konversi, lanjutkan ke **Catat Pengiriman (DO) → Terbitkan Invoice AR → Catat Pembayaran** sesuai kejadian. Pantau piutangnya di **Keuangan → AR Aging** pada PT penjual.
