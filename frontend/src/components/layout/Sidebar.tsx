import {
  Archive,
  ChartBar,
  ClipboardList,
  Database,
  Envelope,
  FileText,
  Grid2,
  Inbox,
  Invoice,
  ShoppingBag,
  Truck,
  Users,
  Wallet,
} from "reicon-react"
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
    title: "Accounts Payable Aging",
    group: "Finance",
    description: "Track outstanding vendor balances and due dates.",
    icon: Grid2,
  },
  arAging: {
    label: "AR Aging",
    title: "Accounts Receivable Aging",
    group: "Finance",
    description:
      "Track unpaid customer balances and overdue buckets for the active PT.",
    icon: ChartBar,
  },
  orders: {
    label: "Purchase Order",
    title: "Purchase Order",
    group: "Procurement",
    description: "Manage vendor orders, approvals, receipts, and invoices.",
    icon: FileText,
  },
  requests: {
    label: "Purchase Request",
    title: "Purchase Request",
    group: "Procurement",
    description: "Submit and review purchase requests before creating a PO.",
    icon: ClipboardList,
  },
  inbox: {
    label: "Intercompany Inbox",
    title: "Intercompany Inbox",
    group: "Procurement",
    description:
      "Review intercompany purchase orders issued to this business unit and convert approved orders into Sales Orders.",
    icon: Inbox,
  },
  o2cGuide: {
    label: "Panduan O2C",
    title: "Panduan Order to Cash",
    group: "Order to Cash",
    description: "Ikuti transaksi PT penjual dari pesanan pelanggan hingga pelunasan piutang.",
    icon: ClipboardList,
  },
  customers: {
    label: "Customers",
    title: "Customers",
    group: "Order to Cash",
    description:
      "Manage external and intercompany buyers for the active business unit.",
    icon: Users,
  },
  salesOrders: {
    label: "Sales Orders",
    title: "Sales Orders",
    group: "Order to Cash",
    description:
      "Create customer orders, convert intercompany POs, and track delivery to payment.",
    icon: ShoppingBag,
  },
  deliveries: {
    label: "Deliveries & Returns",
    title: "Deliveries & Returns",
    group: "Order to Cash",
    description:
      "Record Delivery Orders (DO), pre-invoice returns, and issue AR invoices.",
    icon: Truck,
  },
  salesInvoices: {
    label: "AR Invoices",
    title: "Accounts Receivable Invoices",
    group: "Order to Cash",
    description:
      "Issue customer invoices from deliveries, monitor due dates, and collect payments.",
    icon: Invoice,
  },
  paymentReceipts: {
    label: "Payment Receipts",
    title: "Payment Receipts",
    group: "Order to Cash",
    description:
      "Record and review incoming customer payment receipts against AR invoices.",
    icon: Wallet,
  },
  archive: {
    label: "PO Archive",
    title: "PO Archive",
    group: "Reference",
    description: "Find purchase orders from the legacy system.",
    icon: Archive,
  },
  leads: {
    label: "Leads Inbox",
    title: "Commercial Leads",
    group: "Commercial",
    description: "Review incoming B2B buyer inquiries.",
    icon: Envelope,
  },
  master: {
    label: "Master Data",
    title: "Master Data & Users",
    group: "Administration",
    description:
      "Manage vendors, poultry items, payment terms, PT profiles, and user access.",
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
      <SidebarContent className="py-3">
        <nav
          aria-label="ERP navigation"
          className="flex flex-col gap-2 group-data-[collapsible=icon]:gap-1"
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
                            className="h-9 text-sm font-medium"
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
