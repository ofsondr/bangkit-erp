import {
  Archive,
  BookOpen,
  CalendarCheck,
  ChartBar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Database,
  FileText,
  FileVerified,
  Grid2,
  Inbox,
  Invoice,
  Layers,
  ShoppingBag,
  Truck,
  Users,
  Wallet,
  Warehouse,
} from "@/components/icons"
import {
  Sidebar as SidebarRoot,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarNav,
  useSidebar,
} from "@/components/smoothui/sidebar"
import { Brand } from "./Brand"

export const navigation = {
  ownerDashboard: {
    label: "Dashboard Owner",
    title: "Dashboard Owner",
    group: "Ringkasan",
    description:
      "Ringkasan eksekutif lintas PT: posisi AR/AP, stok gudang, closing bulanan, dan PPN.",
    icon: Layers,
  },
  aging: {
    label: "AP Aging",
    title: "Umur Utang (AP Aging)",
    group: "Keuangan",
    description: "Saldo tagihan vendor yang belum lunas berdasarkan jatuh tempo.",
    icon: Grid2,
  },
  arAging: {
    label: "AR Aging",
    title: "Umur Piutang (AR Aging)",
    group: "Keuangan",
    description: "Saldo tagihan pelanggan yang belum lunas untuk PT aktif.",
    icon: ChartBar,
  },
  closing: {
    label: "Closing Bulanan",
    title: "Laporan Closing Bulanan",
    group: "Keuangan",
    description:
      "Ringkasan closing bulanan AR/AP dan rekap PPN masa pajak untuk PT aktif.",
    icon: CalendarCheck,
  },
  inventory: {
    label: "Stok & Gudang",
    title: "Inventaris & Stok",
    group: "Operasional",
    description:
      "Saldo stok real-time, riwayat mutasi, dan transfer stok untuk PT aktif.",
    icon: Warehouse,
  },
  stockAdjustment: {
    label: "Saldo Awal & Penyesuaian",
    title: "Saldo Awal & Penyesuaian Stok",
    group: "Operasional",
    description:
      "Catat saldo awal gudang dan penyesuaian tambah/kurang stok beserta alasan audit.",
    icon: ClipboardCheck,
  },
  orders: {
    label: "Purchase Order",
    title: "Purchase Order",
    group: "Pengadaan",
    description: "Pesanan ke vendor, persetujuan, penerimaan barang, dan tagihan.",
    icon: FileText,
  },
  requests: {
    label: "Purchase Request",
    title: "Purchase Request",
    group: "Pengadaan",
    description: "Permintaan pembelian internal sebelum membuat PO.",
    icon: ClipboardList,
  },
  inbox: {
    label: "Inbox Intercompany",
    title: "Inbox Intercompany",
    group: "Pengadaan",
    description: "PO intercompany masuk yang siap dikonversi menjadi Sales Order.",
    icon: Inbox,
  },
  customerPurchaseOrders: {
    label: "PO Pelanggan",
    title: "PO Pelanggan",
    group: "Order to Cash",
    description:
      "PO masuk dari pelanggan, validasi kelayakan, dan konversi ke Sales Order.",
    icon: FileVerified,
  },
  salesOrders: {
    label: "Sales Order",
    title: "Sales Order",
    group: "Order to Cash",
    description: "Pesanan pelanggan dari pengiriman hingga pelunasan.",
    icon: ShoppingBag,
  },
  deliveries: {
    label: "Pengiriman & Retur",
    title: "Pengiriman & Retur",
    group: "Order to Cash",
    description: "Surat jalan (DO), retur sebelum invoice, dan penagihan.",
    icon: Truck,
  },
  salesInvoices: {
    label: "Invoice AR",
    title: "Invoice Piutang (AR)",
    group: "Order to Cash",
    description: "Tagihan pelanggan, jatuh tempo, dan status penagihan.",
    icon: Invoice,
  },
  paymentReceipts: {
    label: "Penerimaan Pembayaran",
    title: "Penerimaan Pembayaran",
    group: "Order to Cash",
    description: "Pembayaran masuk dari pelanggan untuk invoice AR.",
    icon: Wallet,
  },
  customers: {
    label: "Pelanggan",
    title: "Daftar Pelanggan",
    group: "Order to Cash",
    description:
      "Pembeli eksternal dan internal antar-PT beserta profil PPN untuk PT aktif.",
    icon: Users,
  },
  o2cGuide: {
    label: "Panduan O2C",
    title: "Panduan Order to Cash",
    group: "Referensi",
    description: "Panduan singkat alur penjualan dari pesanan hingga pelunasan.",
    icon: BookOpen,
  },
  archive: {
    label: "Arsip PO Lama",
    title: "Arsip PO Lama",
    group: "Referensi",
    description: "Riwayat PO tertutup hasil impor dari sistem lama.",
    icon: Archive,
  },
  master: {
    label: "Master Data",
    title: "Master Data & Pengguna",
    group: "Administrasi",
    description:
      "Pelanggan, vendor, item & PPN, termin pembayaran, profil PT, dan pengguna.",
    icon: Database,
  },
} as const

export type Page = keyof typeof navigation

function SidebarInner({
  pages,
  active,
  onSelect,
}: {
  pages: Page[]
  active: Page
  onSelect: (page: Page) => void
}) {
  const groups = [...new Set(pages.map((page) => navigation[page].group))]
  const { collapsed, isMobile, setOpenMobile, toggle } = useSidebar()

  return (
    <>
      <SidebarHeader>
        <Brand collapsed={collapsed} compact />
      </SidebarHeader>
      <SidebarContent>
        <SidebarNav aria-label="Navigasi ERP">
          {groups.map((group, groupIndex) => (
            <SidebarGroup key={group}>
              <SidebarGroupLabel first={groupIndex === 0}>
                {group}
              </SidebarGroupLabel>
              <SidebarMenu>
                {pages
                  .filter((page) => navigation[page].group === group)
                  .map((page) => {
                    const { label, icon: Icon } = navigation[page]
                    const selected = active === page
                    return (
                      <SidebarMenuItem key={page}>
                        <SidebarMenuButton
                          active={selected}
                          icon={<Icon aria-hidden="true" />}
                          tooltip={label}
                          aria-label={label}
                          onClick={() => {
                            onSelect(page)
                            setOpenMobile(false)
                          }}
                        >
                          {label}
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </SidebarNav>
      </SidebarContent>
      {!isMobile ? (
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                aria-expanded={!collapsed}
                aria-label={
                  collapsed ? "Perluas navigasi" : "Ciutkan navigasi"
                }
                icon={
                  collapsed ? (
                    <ChevronRight aria-hidden="true" />
                  ) : (
                    <ChevronLeft aria-hidden="true" />
                  )
                }
                tooltip={
                  collapsed
                    ? "Perluas navigasi (Ctrl+B)"
                    : "Ciutkan navigasi (Ctrl+B)"
                }
                onClick={toggle}
                className="text-sidebar-muted-foreground hover:text-sidebar-accent-foreground"
              >
                Ciutkan menu
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      ) : null}
    </>
  )
}

export function Sidebar({
  pages,
  active,
  onSelect,
}: {
  pages: Page[]
  active: Page
  onSelect: (page: Page) => void
}) {
  return (
    <SidebarRoot className="print:hidden">
      <SidebarInner pages={pages} active={active} onSelect={onSelect} />
    </SidebarRoot>
  )
}