# Panduan Order to Cash

## Akun demo dan PT aktif

1. Untuk latihan penjualan eksternal, masuk sebagai **bmu@bangkit.example** (admin PT Bangkit Mitra Unggas). Gunakan kata sandi yang ditentukan saat DemoSeeder dijalankan.
2. Untuk latihan antar-PT, siapkan **approver.bmu@bangkit.example** untuk persetujuan PO dan **bssp@bangkit.example** untuk penjualan dari PT Bangkit Setia Sentosa Primatama. Admin unit lain tersedia sebagai **gss@bangkit.example** dan **mmm@bangkit.example**.
3. Untuk penagihan dan penerimaan uang, admin unit bisa melanjutkan sendiri atau menyerahkan nomor SO kepada **finance@bangkit.example**. Akun **owner@bangkit.example** dapat memantau piutang lintas unit dengan memilih PT satu per satu. Periksa PT aktif di kanan atas sebelum mulai.

## Daftarkan customer

1. Buka **Order to Cash → Customers**. Cari nama pembeli di PT aktif agar pelanggan yang sama tidak terdaftar dua kali.
2. Klik **New customer**, isi **Customer name**, lalu klik **Add customer**. Untuk latihan, gunakan nama seperti *Katering Melati Demo*.
3. Pastikan nama tersebut muncul di daftar pelanggan eksternal. Untuk pembeli sesama PT grup, langsung ikuti bagian **Penjualan antar-PT**.

## Buat sales order

1. Buka **Sales Orders → New sales order**. Pilih customer eksternal dan isi **Order date**.
2. Pilih item dan satuan yang sesuai. Contoh latihan: 10 kg produk dengan harga Rp30.000 per kg. Periksa kuantitas, harga, pajak, dan total sebelum menyimpan.
3. Klik **Create Sales Order**. Catat nomor SO pada detail pesanan. Gunakan nomor ini untuk menemukan pengiriman dan tagihan yang terkait.

## Catat delivery

1. Buka **Sales Orders**, cari nomor SO, lalu buka detailnya. Klik **Record delivery (DO)**.
2. Isi **Delivery date** sesuai pengiriman, pada atau setelah tanggal SO. Klik **Record delivery**.
3. Buka **Deliveries & Returns**, cari nomor SO dan periksa nomor DO. Jika seluruh kiriman dikembalikan, ikuti bagian **Retur sebelum invoice** sebelum menerbitkan tagihan.

## Terbitkan invoice

1. Buka **AR Invoices → Issue AR invoice**. Pada **Delivery (pending invoice)**, pilih DO yang sesuai dengan pengiriman.
2. Isi **Invoice date** dan **Due date** sesuai kesepakatan pembayaran. Cocokkan pelanggan dan nominal dengan SO.
3. Klik **Issue AR invoice**. Cari nomor invoice di **AR Invoices** dan cek tanggal jatuh tempo serta saldo yang perlu ditagih.

## Catat payment

1. Saat uang diterima, buka **Payment Receipts → Record receipt**. Pilih nomor tagihan pada **Open AR invoice**.
2. Isi **Payment date** dan **Receipt amount (IDR)** sebesar pembayaran aktual. Untuk mencoba cicilan, masukkan sebagian dari saldo.
3. Klik **Record receipt**. Cocokkan nomor bukti penerimaan dengan invoice. Setelah cicilan berikutnya masuk, ulangi untuk invoice yang sama hingga saldo nol dan status **Paid**.

## Baca AR Aging

1. Buka **Finance → AR Aging** dan pilih PT penjual. Cari invoice yang belum lunas.
2. Baca saldo menurut jatuh tempo: **Current** untuk yang belum terlambat, lalu 1–30 hari, 31–60 hari, dan lebih dari 60 hari keterlambatan. Prioritaskan penagihan dari invoice tertua.
3. Cocokkan saldo dengan total invoice dikurangi seluruh pembayaran. Setelah pelunasan, invoice keluar dari daftar piutang terbuka. Riwayatnya tetap dapat ditelusuri di **Payment Receipts**.

## Retur sebelum invoice

1. Untuk mencoba jalur ini, buat SO dan DO kedua. Gunakan pengiriman yang seluruhnya dikembalikan dan belum ditagihkan.
2. Buka **Deliveries & Returns**, cari DO, lalu klik **Return**. Isi **Return date** dan **Return reason** sesuai kejadian.
3. Periksa lagi nomor DO sebelum klik **Confirm return**. Retur berlaku untuk seluruh pengiriman dan menutup jalur invoice untuk DO tersebut. Periksa nomor RT dan alasannya di tab **Returns before invoice (RT)**.

## Penjualan antar-PT

1. Di PT BMU sebagai pembeli, buka **Procurement → Purchase Order**. Buat PO dengan vendor internal, misalnya PT BSSP. Isi item, jumlah dan harga, simpan lalu ajukan persetujuan. Masuk sebagai approver BMU dan setujui PO sesuai alur persetujuan unit.
2. Masuk sebagai admin PT penjual (BSSP pada contoh). Buka **Procurement → Intercompany Inbox**, cocokkan nomor PO BMU, lalu klik **Convert to SO**. Periksa tanggal dan konfirmasi konversi.
3. Buka **Sales Orders** di PT penjual. Periksa referensi PO, item, pajak, dan customer internal BMU yang dibuat saat konversi. Satu PO hanya dapat dikonversi sekali.
4. Dari SO hasil konversi, lanjutkan ke **Record delivery (DO) → Issue AR invoice → Record receipt** sesuai kejadian. Pantau piutangnya di **Finance → AR Aging** pada PT penjual.
