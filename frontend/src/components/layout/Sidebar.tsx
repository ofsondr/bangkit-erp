import {
  Archive,
  CalendarCheck,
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
  Warehouse,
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
    description: "Unpaid vendor balances by due date.",
    icon: Grid2,
  },
  arAging: {
    label: "AR Aging",
    title: "Accounts Receivable Aging",
    group: "Finance",
    description: "Unpaid customer balances for the active PT.",
    icon: ChartBar,
  },
  closing: {
    label: "Monthly Closing",
    title: "Monthly Closing",
    group: "Finance",
    description:
      "Monthly AR/AP gross closing summary for the active PT (POC mapping).",
    icon: CalendarCheck,
  },
  inventory: {
    label: "Inventory",
    title: "Inventory & Stock",
    group: "Operations",
    description:
      "Real-time stock balances, movement ledger, and transfers for the active PT.",
    icon: Warehouse,
  },
  orders: {
    label: "Purchase Order",
    title: "Purchase Order",
    group: "Procurement",
    description: "Vendor orders, approvals, receipts, and bills.",
    icon: FileText,
  },
  requests: {
    label: "Purchase Request",
    title: "Purchase Request",
    group: "Procurement",
    description: "Internal requests before creating a PO.",
    icon: ClipboardList,
  },
  inbox: {
    label: "Intercompany Inbox",
    title: "Intercompany Inbox",
    group: "Procurement",
    description: "Incoming intercompany POs ready to convert to SO.",
    icon: Inbox,
  },
  o2cGuide: {
    label: "Panduan O2C",
    title: "Panduan Order to Cash",
    group: "Order to Cash",
    description: "Panduan singkat alur pesanan hingga pelunasan.",
    icon: ClipboardList,
  },
  customers: {
    label: "Customers",
    title: "Customers",
    group: "Order to Cash",
    description: "External and intercompany buyers for the active PT.",
    icon: Users,
  },
  salesOrders: {
    label: "Sales Orders",
    title: "Sales Orders",
    group: "Order to Cash",
    description: "Customer orders from delivery to payment.",
    icon: ShoppingBag,
  },
  deliveries: {
    label: "Deliveries & Returns",
    title: "Deliveries & Returns",
    group: "Order to Cash",
    description: "Delivery orders, pre-invoice returns, and billing.",
    icon: Truck,
  },
  salesInvoices: {
    label: "AR Invoices",
    title: "Accounts Receivable Invoices",
    group: "Order to Cash",
    description: "Customer invoices, due dates, and collections.",
    icon: Invoice,
  },
  paymentReceipts: {
    label: "Payment Receipts",
    title: "Payment Receipts",
    group: "Order to Cash",
    description: "Incoming customer payments applied to AR invoices.",
    icon: Wallet,
  },
  archive: {
    label: "PO Archive",
    title: "PO Archive",
    group: "Reference",
    description: "Historical PO records from legacy imports.",
    icon: Archive,
  },
  leads: {
    label: "Leads Inbox",
    title: "Commercial Leads",
    group: "Commercial",
    description: "Incoming B2B buyer inquiries.",
    icon: Envelope,
  },
  master: {
    label: "Master Data",
    title: "Master Data & Users",
    group: "Administration",
    description: "Vendors, items, payment terms, PTs, and users.",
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
      <SidebarHeader className="h-15 flex-row items-center border-b border-sidebar-border px-4 py-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <Brand collapseWithSidebar compact />
      </SidebarHeader>
      <SidebarContent className="py-4">
        <nav
          aria-label="ERP navigation"
          className="flex flex-col gap-3 group-data-[collapsible=icon]:gap-1.5"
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
                            className="h-9 rounded-lg text-sm font-medium"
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
