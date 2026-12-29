import {
  Archive,
  CalendarCheck,
  ChartBar,
  ClipboardList,
  Database,
  FileText,
  FileVerified,
  Grid2,
  Inbox,
  Invoice,
  ShoppingBag,
  Truck,
  Users,
  Wallet,
  Warehouse,
} from "@/components/icons"
import {
  Sidebar as SidebarRoot,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import { Brand } from "./Brand"

export const navigation = {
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
      "Ringkasan closing bruto AR/AP bulanan untuk PT aktif (pemetaan POC).",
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
  o2cGuide: {
    label: "Panduan O2C",
    title: "Panduan Order to Cash",
    group: "Order to Cash",
    description: "Panduan singkat alur penjualan dari pesanan hingga pelunasan.",
    icon: ClipboardList,
  },
  customers: {
    label: "Pelanggan",
    title: "Daftar Pelanggan",
    group: "Order to Cash",
    description:
      "Pembeli eksternal dan internal antar-PT beserta profil PPN untuk PT aktif.",
    icon: Users,
  },
  customerPurchaseOrders: {
    label: "PO Pelanggan",
    title: "PO Pelanggan",
    group: "Order to Cash",
    description:
      "Catat PO masuk dari pelanggan, validasi harga, stok, dan tagihan jatuh tempo, lalu konversi ke Sales Order sekali klik.",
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

export function Sidebar({
  pages,
  active,
  onSelect,
}: {
  pages: Page[]
  active: Page
  onSelect: (page: Page) => void
}) {
  const groups = [...new Set(pages.map((page) => navigation[page].group))]
  const { setOpenMobile } = useSidebar()

  return (
    <SidebarRoot
      collapsible="icon"
      className="border-sidebar-border print:hidden"
    >
      <SidebarHeader className="h-16 flex-row items-center border-b border-sidebar-border px-4 py-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <Brand collapseWithSidebar compact />
      </SidebarHeader>
      <SidebarContent className="py-4">
        <nav
          aria-label="Navigasi ERP"
          className="flex flex-col gap-3.5 group-data-[collapsible=icon]:gap-2"
        >
          {groups.map((group) => (
            <SidebarGroup key={group}>
              <SidebarGroupLabel className="text-[11px] font-semibold tracking-wider text-sidebar-muted-foreground uppercase">
                {group}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-1">
                  {pages
                    .filter((page) => navigation[page].group === group)
                    .map((page) => {
                      const { label, icon: Icon } = navigation[page]
                      const selected = active === page
                      return (
                        <SidebarMenuItem key={page}>
                          <SidebarMenuButton
                            type="button"
                            className="h-10 rounded-lg text-[0.9375rem] font-medium"
                            isActive={selected}
                            tooltip={label}
                            aria-label={label}
                            aria-current={selected ? "page" : undefined}
                            onClick={() => {
                              onSelect(page)
                              setOpenMobile(false)
                            }}
                          >
                            <Icon aria-hidden />
                            <span>{label}</span>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      )
                    })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      <SidebarRail />
    </SidebarRoot>
  )
}
