import { HelpCircle } from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { Page } from "./Sidebar"

type GuideEntry = {
  title: string
  audience: string
  summary: string
  steps: string[]
  tips: string[]
}

const guides: Record<Exclude<Page, "o2cGuide">, GuideEntry> = {
  ownerDashboard: {
    title: "Panduan Dashboard Owner",
    audience: "Khusus Owner & Superadmin",
    summary:
      "Ringkasan eksekutif lintas seluruh PT Bangkit Corp dalam satu layar: posisi piutang (AR), utang (AP), estimasi nilai dan risiko stok gudang, arus kas closing, serta posisi PPN.",
    steps: [
      "Pilih periode closing di kanan atas untuk melihat angka closing bulanan, tren arus kas, dan posisi PPN pada bulan tersebut.",
      "Tinjau atau setujui Purchase Order yang menunggu persetujuan langsung dari panel atas tanpa berpindah halaman.",
      "Gunakan grafik perbandingan lintas PT untuk mendeteksi ketidakseimbangan AR/AP, komposisi umur tagihan, PPN Kurang/Lebih Bayar, serta distribusi nilai stok.",
      "Klik tombol AR, Stok, atau Closing pada baris PT di tabel Ringkasan Lintas PT (atau baris stok rendah) untuk langsung masuk ke detail PT tersebut.",
    ],
    tips: [
      "Estimasi nilai stok dihitung otomatis dari saldo stok real-time dikali harga rata-rata PO per SKU sebagai acuan cepat lintas PT.",
      "Saldo AR/AP terbuka selalu menampilkan posisi real-time per hari ini, sedangkan tren closing dan PPN mengikuti periode yang dipilih.",
    ],
  },
  aging: {
    title: "Panduan Dashboard AP Aging",
    audience: "Owner & Finance Holding",
    summary:
      "Pantau tagihan vendor yang belum lunas atau dibayar sebagian di keempat entitas Bangkit Corp, dikelompokkan berdasarkan prioritas jatuh tempo.",
    steps: [
      "Tinjau Purchase Order yang menunggu persetujuan di panel atas, lalu klik Tinjau atau Setujui.",
      "Ganti tampilan antara Real Cash Out (vendor eksternal) dan Intercompany (tagihan internal grup) lewat tab di bagian atas.",
      "Pilih Semua PT atau fokus ke satu PT tertentu, lalu gunakan Ekspor CSV atau Salin WA untuk pelaporan.",
      "Cek belanja bulanan per PT dan 5 vendor eksternal terbesar pada grafik ringkasan di bawah tabel tagihan terbuka.",
    ],
    tips: [
      "Real Cash Out memisahkan transaksi internal grup agar Anda selalu melihat arus kas keluar sebenarnya.",
      "Tanggal jatuh tempo dihitung otomatis dari tanggal invoice ditambah termin pembayaran (TOP) pada PO.",
    ],
  },
  arAging: {
    title: "Panduan Dashboard AR Aging",
    audience: "Owner, Finance Holding & Tim Unit",
    summary:
      "Pantau tagihan pelanggan yang belum lunas untuk PT aktif dalam kelompok Belum JT, 1–30 hari, 31–60 hari, dan >60 hari lewat jatuh tempo.",
    steps: [
      "Pilih PT yang ingin diperiksa melalui pemilih PT Aktif di kanan atas.",
      "Lihat total sisa piutang dan persentase tiap kelompok jatuh tempo pada kartu ringkasan dan grafik.",
      "Tinjau daftar invoice AR terbuka yang diurutkan dari jatuh tempo terdekat, klik Catat Pembayaran untuk mencatat uang masuk, atau klik baris untuk membuka Sales Order terkait.",
    ],
    tips: [
      "AR Aging selalu menampilkan data sesuai PT Aktif yang sedang dipilih.",
      "Begitu invoice AR lunas sepenuhnya, data akan otomatis hilang dari daftar AR Aging.",
    ],
  },
  closing: {
    title: "Panduan Closing Bulanan",
    audience: "Owner, Finance Holding & Tim Unit",
    summary:
      "Tinjau ringkasan aktivitas debit/kredit bruto AR dan AP bulanan untuk PT aktif menggunakan pemetaan akun sementara POC.",
    steps: [
      "Pilih PT aktif melalui pemilih PT di kanan atas lalu pilih bulan dan tahun periode laporan.",
      "Periksa empat kartu ringkasan KPI dan tabel total periode berdasarkan Invoice AR, Penerimaan AR, Invoice AP, dan Pembayaran AP.",
      "Klik kartu ringkasan atau gunakan filter untuk menyaring daftar entri per dokumen di bawahnya.",
    ],
    tips: [
      "Sales Gross dan Purchases Gross adalah pemetaan bruto sementara untuk POC yang dihitung langsung dari dokumen tersimpan.",
      "Saldo awal, pemisahan PPN/pajak, HPP/COGS, rekonsiliasi bank, posting GL permanen, dan kunci periode belum termasuk dalam POC ini.",
    ],
  },
  inventory: {
    title: "Panduan Inventaris & Stok",
    audience: "Admin Unit, Owner, Admin & Akses Lihat-Saja",
    summary:
      "Pantau saldo stok real-time per site dan gudang, telusuri riwayat mutasi bertanda (+/-), dan lakukan transfer stok langsung.",
    steps: [
      "Periksa saldo real-time di tab Saldo Stok, saring menurut site, gudang, atau saldo negatif, lalu pastikan jumlah tersedia.",
      "Buka tab Riwayat Mutasi untuk melacak penerimaan PO, pengiriman SO, retur, dan transfer stok beserta tanda masuk/keluar.",
      "Klik Transfer Stok (atau tombol Transfer pada baris stok positif) untuk memindahkan stok di dalam PT aktif atau antar-PT (khusus Owner/Admin).",
    ],
    tips: [
      "Akun Admin Unit dapat mentransfer stok antar-site/gudang dalam PT aktif; transfer lintas PT memerlukan akses Owner atau Admin.",
      "Saldo negatif ditampilkan apa adanya jika pengiriman Sales Order dicatat sebelum stok awal atau penerimaan PO masuk.",
      "Setiap transfer membawa referensi UUID unik sehingga pengiriman ulang tidak akan menggandakan mutasi.",
    ],
  },
  stockAdjustment: {
    title: "Panduan Saldo Awal & Adjustment Stok",
    audience: "Admin Unit, Owner, Admin & Akses Lihat-Saja",
    summary:
      "Catat saldo awal gudang dan penyesuaian tambah/kurang stok per PT, site, gudang, item, dan satuan dengan alasan wajib serta jejak audit lengkap.",
    steps: [
      "Pilih PT aktif di kanan atas (Owner/Admin juga dapat memilih PT langsung di dalam formulir pencatatan).",
      "Klik Catat Saldo Awal / Adjustment, lalu pilih jenis: Saldo Awal (+), Penyesuaian Tambah (+), atau Penyesuaian Kurang (-).",
      "Pilih item, satuan (UoM), site, gudang, tanggal efektif, jumlah, serta isi alasan wajib (minimal 3 karakter).",
      "Periksa estimasi saldo sebelum dan sesudah perubahan, lalu simpan. Mutasi otomatis tercatat di Riwayat Mutasi dan saldo stok langsung diperbarui.",
    ],
    tips: [
      "Alasan wajib diisi pada setiap pencatatan agar seluruh perubahan stok memiliki jejak audit pengguna dan waktu yang jelas.",
      "Penyesuaian kurang (-) tidak dapat melebihi saldo tersedia pada lokasi site/gudang tersebut.",
      "Referensi UUID unik mencegah duplikasi pencatatan jika tombol simpan tertekan ulang.",
    ],
  },
  orders: {
    title: "Panduan Purchase Order",
    audience: "Admin Unit, Approver, Finance & Owner",
    summary:
      "Buat Purchase Order eksternal maupun intercompany, jalankan persetujuan, cetak PDF ber-kop PT, serta pantau penerimaan barang, invoice, dan pembayaran.",
    steps: [
      "Pastikan PT Aktif di kanan atas sudah benar sebelum membuat atau memeriksa dokumen.",
      "Klik Buat PO baru, atau klik Duplikat pada PO lama untuk pesanan berulang. Pilih PR yang sudah disetujui untuk mengisi daftar item secara otomatis.",
      "Ajukan draf untuk persetujuan. PO yang ditolak menampilkan alasan penolakan dan bisa diperbaiki lewat Revisi & Ajukan Ulang.",
      "Setelah disetujui, gunakan Cetak PDF untuk salinan resmi ber-kop PT atau Ekspor CSV untuk mengunduh daftar PO.",
      "Catat Penerimaan Barang (GR), Invoice, dan Pembayaran di bagian bawah PO. Termin Tunai/COD atau Uang Muka (DP) bisa dibayarkan sebelum barang diterima lengkap dengan catatan riwayat aktivitas.",
    ],
    tips: [
      "Hanya PT Bangkit Mitra Unggas (Distribusi) yang dapat membuat PO intercompany ke PT Bangkit Setia Sentosa Primatama, PT Gemilang Setia Sejahtera, atau PT Mustika Mitra Mandiri.",
      "Setiap PT memiliki format penomoran PO dan periode reset nomor masing-masing.",
    ],
  },
  requests: {
    title: "Panduan Purchase Request",
    audience: "Admin Unit & Approver",
    summary:
      "Catat permintaan pembelian internal dari farm atau RPA sebelum menerbitkan Purchase Order resmi. Bersifat opsional untuk PO mendesak.",
    steps: [
      "Klik Buat PR, pilih tanggal permintaan, tambahkan item beserta jumlah dan satuannya (Sak, Kg, Box, Ekor, Pcs, Trip), lalu simpan sebagai draf.",
      "Klik Buka pada baris PR untuk melihat detail item dan catatan sebelum mengambil tindakan.",
      "Ajukan draf agar Approver unit dapat meninjau lalu menyetujui atau menolak.",
      "Setelah disetujui, PR akan muncul di pilihan Referensi PR saat membuat PO baru dan mengisi daftar item secara otomatis.",
    ],
    tips: [
      "Mengonversi PR yang disetujui ke PO akan otomatis mengubah status PR menjadi Dikonversi ke PO agar tidak dipesan dua kali.",
    ],
  },
  inbox: {
    title: "Panduan Inbox Intercompany",
    audience:
      "PT Bangkit Setia Sentosa Primatama, PT Gemilang Setia Sejahtera & PT Mustika Mitra Mandiri",
    summary:
      "Menampilkan Purchase Order intercompany yang sudah disetujui dari PT Bangkit Mitra Unggas ke PT produksi aktif, lengkap dengan konversi langsung ke Sales Order.",
    steps: [
      "Pilih salah satu PT produksi prinsipal pada pemilih PT Aktif di kanan atas.",
      "Lihat daftar pesanan masuk yang sudah disetujui dari PT Bangkit Mitra Unggas di tabel.",
      "Klik Buka untuk memeriksa rincian item, atau klik Konversi ke SO untuk membuat Sales Order di PT ini.",
    ],
    tips: [
      "Konversi PO intercompany otomatis mendaftarkan PT pembeli sebagai pelanggan intercompany serta menyalin seluruh item dan pajak.",
      "Setiap PO intercompany hanya bisa dikonversi satu kali.",
    ],
  },
  customers: {
    title: "Panduan Daftar Pelanggan",
    audience: "Admin Unit & Owner/Admin",
    summary:
      "Kelola data pelanggan untuk tiap PT dalam transaksi Order to Cash.",
    steps: [
      "Pilih PT Aktif melalui pemilih di kanan atas.",
      "Klik Pelanggan Baru untuk mendaftarkan pembeli eksternal di PT aktif.",
      "Gunakan filter kanal untuk memisahkan pembeli eksternal dan pelanggan intercompany.",
    ],
    tips: [
      "Pelanggan intercompany terdaftar otomatis saat Anda mengonversi PO intercompany masuk menjadi Sales Order.",
    ],
  },
  customerPurchaseOrders: {
    title: "Panduan PO Pelanggan",
    audience: "Admin Unit, Finance Holding & Owner/Admin",
    summary:
      "Terima PO dari pelanggan eksternal, validasi kelayakan harga, stok, dan tagihan jatuh tempo, lalu naikkan menjadi Sales Order dalam sekali klik.",
    steps: [
      "Klik Catat PO Pelanggan untuk menginput nomor PO pelanggan, pelanggan eksternal, tanggal PO, tanggal kirim diminta, lampiran PO (opsional), dan daftar item beserta PPN.",
      "Buka detail PO Pelanggan untuk meninjau hasil pemeriksaan harga, ketersediaan stok unit, serta status tagihan jatuh tempo pelanggan.",
      "Klik Validasi PO untuk memverifikasi kelayakan ke server, atau klik Tolak PO dengan alasan jelas bila pesanan tidak dapat diproses.",
      "Klik Buat SO dari PO untuk mengonversi PO Pelanggan menjadi Sales Order secara otomatis dan idempotent (aman bila diklik ulang).",
    ],
    tips: [
      "Nomor PO pelanggan bersifat unik untuk setiap pelanggan pada PT aktif.",
      "Pelanggan yang masih memiliki invoice AR jatuh tempo belum lunas atau stok unit yang kurang akan otomatis ditahan saat validasi maupun konversi.",
    ],
  },
  salesOrders: {
    title: "Panduan Sales Order",
    audience: "Admin Unit, Finance Holding & Owner/Admin",
    summary:
      "Konversi PO Pelanggan maupun PO Intercompany yang sudah masuk, buat SO Manual untuk order tanpa PO, dan jalankan alur Order to Cash hingga lunas.",
    steps: [
      "Klik Buat Sales Order lalu pilih PO Pelanggan yang belum terkonversi pada tab Dari PO Pelanggan untuk meninjau detail dan mengonversinya langsung tanpa input ulang.",
      "Untuk pesanan langsung tanpa dokumen PO Pelanggan, pilih tab SO Manual (Tanpa PO) di form Sales Order.",
      "Untuk penjualan antar-PT, gunakan tombol Konversi PO Intercompany.",
      "Buka detail Sales Order untuk mencatat Pengiriman (DO), menerbitkan Invoice AR (atau Catat Retur sebelum invoice), lalu mencatat Penerimaan Pembayaran hingga Lunas.",
    ],
    tips: [
      "Gunakan tab Dari PO Pelanggan jika PO sudah masuk agar tidak terjadi input manual ganda.",
      "Nomor dokumen (SO, DO, RT, AR, RC) dibuat otomatis mengikuti format penomoran masing-masing PT.",
    ],
  },
  deliveries: {
    title: "Panduan Pengiriman & Retur",
    audience: "Admin Unit, Finance Holding & Owner/Admin",
    summary:
      "Kelola Surat Jalan / Delivery Order (DO) dan retur penjualan penuh sebelum invoice (RT) untuk PT aktif.",
    steps: [
      "Klik Catat Pengiriman untuk menerbitkan DO bagi Sales Order yang masih terbuka.",
      "Pada pengiriman berstatus Belum Ditagih, klik Terbitkan Invoice untuk membuat invoice AR atau Retur untuk mencatat pengembalian penuh sebelum penagihan.",
      "Buka tab Retur Sebelum Invoice (RT) untuk melihat seluruh retur penjualan beserta alasannya.",
    ],
    tips: [
      "Retur hanya diperbolehkan sebelum invoice AR diterbitkan dan otomatis menutup jalur penagihan untuk pengiriman tersebut.",
    ],
  },
  salesInvoices: {
    title: "Panduan Invoice AR",
    audience: "Admin Unit, Finance Holding & Owner/Admin",
    summary:
      "Terbitkan invoice piutang (AR) dari pengiriman yang selesai, pantau tanggal jatuh tempo, dan lacak progres pelunasan.",
    steps: [
      "Klik Terbitkan Invoice AR untuk menagih Sales Order yang sudah dikirim dan tidak diretur.",
      "Gunakan filter Belum Dibayar, Dibayar Sebagian, atau Lunas untuk memfokuskan penagihan.",
      "Klik Catat Pembayaran pada invoice yang masih terbuka untuk mencatat uang masuk dari pelanggan.",
    ],
    tips: [
      "Nilai total invoice otomatis mengikuti total Sales Order terkait.",
      "Tanggal jatuh tempo tidak boleh lebih awal dari tanggal invoice.",
    ],
  },
  paymentReceipts: {
    title: "Panduan Penerimaan Pembayaran",
    audience: "Admin Unit, Finance Holding & Owner/Admin",
    summary:
      "Pantau seluruh bukti penerimaan pembayaran pelanggan (RC) yang dialokasikan ke invoice AR.",
    steps: [
      "Klik Catat Pembayaran untuk mencatat pembayaran sebagian atau pelunasan atas invoice AR yang masih terbuka.",
      "Gunakan tombol Isi sisa tagihan di dialog untuk langsung mengisi seluruh sisa yang belum dibayar.",
      "Klik baris mana saja untuk membuka Sales Order terkait beserta progres penagihannya.",
    ],
    tips: [
      "Tanggal pembayaran harus sama dengan atau setelah tanggal invoice, dan total pembayaran tidak boleh melebihi nilai invoice.",
    ],
  },
  archive: {
    title: "Panduan Arsip PO Lama",
    audience: "Owner & Finance Holding",
    summary:
      "Pencarian riwayat baca-saja untuk Purchase Order tertutup yang diimpor dari sistem Excel/Macro sebelumnya.",
    steps: [
      "Ketik nomor PO lama atau nama vendor pada kolom pencarian, lalu tekan Cari.",
      "Unduh Templat CSV dan klik Impor CSV untuk memigrasikan riwayat PO lama secara rapi saat cut-off.",
    ],
    tips: [
      "Data arsip disimpan di tabel terpisah dan tidak memengaruhi AP Aging aktif maupun penomoran PO baru.",
      "PO yang masih berjalan saat cut-off dicatat sebagai PO aktif dengan nomor lamanya diisi di kolom Nomor PO lama.",
    ],
  },
  master: {
    title: "Panduan Master Data & Pengguna",
    audience: "Admin Unit, Finance Holding & Owner/Admin",
    summary:
      "Kelola data vendor, katalog item unggas, termin pembayaran, profil legal PT, dan akun pengguna langsung dari ERP.",
    steps: [
      "Tambah atau perbarui vendor eksternal di tab Vendor. Vendor internal PT dilindungi agar tidak terhapus atau terputus relasinya.",
      "Atur SKU, kategori, dan satuan default (Sak, Kg, Box, Ekor, Pcs, Trip) di tab Item & Satuan.",
      "Perbarui alamat kop surat, NPWP, logo, dan jumlah tahap persetujuan PO di tab Unit Bisnis (Owner/Admin).",
      "Buat akun, atur cakupan PT, aktif/nonaktifkan akses, atau reset kata sandi di tab Pengguna & Peran (Owner/Admin).",
    ],
    tips: [
      "Menonaktifkan vendor atau item akan menyembunyikannya dari draf PO baru tanpa menghapus riwayat transaksi lama.",
    ],
  },
}

export function InfoTooltip({
  text,
  label = "Informasi selengkapnya",
}: {
  text: string
  label?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          />
        }
      >
        <HelpCircle aria-hidden className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  )
}

export function PageGuide({ page }: { page: Page }) {
  if (page === "o2cGuide") return null
  const guide = guides[page]

  return (
    <Dialog>
      <Tooltip>
        <TooltipTrigger
          render={
            <DialogTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-screen-only
                />
              }
            />
          }
        >
          <HelpCircle aria-hidden data-icon="inline-start" />
          Panduan
        </TooltipTrigger>
        <TooltipContent>Buka panduan langkah demi langkah halaman ini</TooltipContent>
      </Tooltip>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{guide.title}</DialogTitle>
            <Badge variant="secondary">{guide.audience}</Badge>
          </div>
          <DialogDescription>{guide.summary}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Langkah demi langkah
            </h3>
            <ol className="flex flex-col gap-2 text-sm">
              {guide.steps.map((step, index) => (
                <li key={step} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
          <Separator />
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Aturan &amp; catatan penting
            </h3>
            <ul className="flex list-disc flex-col gap-2 pl-4 text-sm text-muted-foreground">
              {guide.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        </div>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
