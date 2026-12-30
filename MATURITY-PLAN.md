# Rencana penerimaan Bangkit ERP
Target 30 Desember 2026 sampai 30 Januari 2027. Setiap tahap menggunakan branch tersendiri, data uji sementara dan bukti hasil tes. Hyue menangani deployment.

| Periode | Hasil yang diuji | Kriteria penerimaan |
| --- | --- | --- |
| 30 Des–5 Jan | Stok dan reservasi per PT, site, gudang, item dan satuan. Pemisahan barang dan jasa. | Dua permintaan untuk stok terakhir tidak bisa sama-sama berhasil. Reservasi dapat dipenuhi atau dilepas sekali. Jasa dapat dibeli tanpa menambah stok, termasuk lewat penerimaan vendor. |
| 6–12 Jan | Pencocokan PO vendor, penerimaan dan tagihan per baris. Validasi Customer PO. | Tagihan kumulatif tidak melampaui penerimaan atau nilai yang disetujui. Customer PO tidak bisa dikonversi ganda atau digunakan oleh PT/pelanggan lain. |
| 13–19 Jan | Pengiriman, penagihan dan retur parsial. Hak akses menurut peran, PT dan aksi. | Sisa pesanan dan saldo tagihan cocok setelah dua pengiriman dan satu retur. Retur melebihi jumlah terkirim ditolak. Aksi di luar kewenangan ditolak melalui API. |
| 20–26 Jan | Penutupan periode per PT, analitik satuan dan PDF multipage. | Posting bertanggal dalam periode terkunci ditolak di setiap jalur. Satuan berbeda hanya dijumlahkan dengan konversi yang disetujui. PDF asli menampilkan semua baris dan total pada dokumen panjang. |
| 27–30 Jan | Uji penerimaan, perbaikan dan serah terima ke Hyue. | Jalankan skenario ujung ke ujung dan uji konkurensi pada database sementara dengan mesin setara produksi. Catat commit, hasil dan temuan terbuka per tahap. |
