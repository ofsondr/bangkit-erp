import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { differenceInCalendarDays } from "date-fns"
import {
  ArrowUpRight,
  Invoice,
  Plus,
  Refresh,
  Search,
  Wallet,
  X,
} from "reicon-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { DataTable } from "@/components/layout/DataTable"
import {
  EmptyState,
  ErrorMessage,
  Pagination,
} from "@/components/layout/feedback"
import { OptionSelect } from "@/components/layout/OptionSelect"
import { DueDateBadge, StatusBadge } from "@/components/layout/StatusBadge"
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { parseIsoDate, rupiah, tanggal, today } from "@/utils/format"
import {
  CreatePaymentReceiptDialog,
  CreateSalesInvoiceDialog,
} from "./O2cDialogs"
import {
  canOperateArFinance,
  centsToDecimal,
  invoicePaymentStatus,
  invoiceRemainingCents,
  paginatedItems,
  paginatedMeta,
  type SalesInvoice,
  type Shipment,
  toCents,
  useO2cList,
  useO2cLookups,
} from "./queries"

function dueBucket(dueDate: string | null | undefined) {
  const parsedDue = parseIsoDate(dueDate)
  const parsedToday = parseIsoDate(today())
  if (!parsedDue || !parsedToday) return 2
  const days = differenceInCalendarDays(parsedDue, parsedToday)
  if (days < 0) return 0
  return days <= 7 ? 1 : 2
}

export function SalesInvoicesPage({
  unit,
  unitInfo,
  role,
  onOpenSalesOrder,
}: {
  unit: number
  unitInfo?: BusinessUnit
  role: Role
  onOpenSalesOrder: (salesOrderId: number) => void
}) {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [issueOpen, setIssueOpen] = useState(false)
  const [receiptTarget, setReceiptTarget] = useState<SalesInvoice | null>(null)

  const query = useO2cList<SalesInvoice>(unit, "/sales-invoices", page)
  const lookups = useO2cLookups(unit)
  const canFinance = canOperateArFinance(role)

  function shipmentLabel(shipment: Shipment) {
    const order = lookups.orderById.get(shipment.sales_order_id)
    if (!order) return `SO #${shipment.sales_order_id}`
    return `${order.number} · ${lookups.customerName(order.customer_id)}`
  }

  function invoiceLabel(invoice: SalesInvoice) {
    const order = lookups.orderForInvoice(invoice)
    if (!order) return `DO #${invoice.shipment_id}`
    return `${order.number} · ${lookups.customerName(order.customer_id)}`
  }

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return paginatedItems(query.data).filter((invoice) => {
      const status = invoicePaymentStatus(invoice)
      if (statusFilter !== "all" && status !== statusFilter) return false
      if (!term) return true
      const shipment = lookups.shipmentById.get(invoice.shipment_id)
      const order = lookups.orderForInvoice(invoice)
      const customer = order
        ? lookups.customerName(order.customer_id).toLowerCase()
        : ""
      return (
        (invoice.number ?? "").toLowerCase().includes(term) ||
        (shipment?.number ?? "").toLowerCase().includes(term) ||
        (order?.number ?? "").toLowerCase().includes(term) ||
        customer.includes(term)
      )
    })
  }, [query.data, search, statusFilter, lookups])

  const meta = paginatedMeta(query.data)

  const hasFilters = Boolean(search.trim()) || statusFilter !== "all"

  const summary = useMemo(() => {
    let invoiced = 0n
    let collected = 0n
    let outstanding = 0n
    for (const inv of lookups.lists.invoices) {
      invoiced += toCents(inv.total_amount)
      collected += toCents(inv.paid_amount)
      outstanding += invoiceRemainingCents(inv)
    }
    return { invoiced, collected, outstanding }
  }, [lookups.lists.invoices])

  const columns: ColumnDef<SalesInvoice>[] = [
    {
      accessorKey: "number",
      header: "AR Invoice / DO",
      cell: ({ row }) => {
        const shipment = lookups.shipmentById.get(row.original.shipment_id)
        const order = lookups.orderForInvoice(row.original)
        return (
          <div className="flex flex-col">
            <span className="font-semibold">{row.original.number}</span>
            <span className="text-xs text-muted-foreground">
              {shipment?.number ?? `DO #${row.original.shipment_id}`}
              {order ? ` · ${order.number}` : ""}
            </span>
          </div>
        )
      },
    },
    {
      id: "customer",
      header: "Customer",
      cell: ({ row }) => {
        const order = lookups.orderForInvoice(row.original)
        return order ? lookups.customerName(order.customer_id) : "-"
      },
    },
    {
      accessorKey: "due_date",
      header: "Due date",
      cell: ({ row }) => {
        const status = invoicePaymentStatus(row.original)
        return (
          <DueDateBadge
            bucket={status === "PAID" ? 2 : dueBucket(row.original.due_date)}
            label={tanggal(row.original.due_date)}
          />
        )
      },
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <StatusBadge status={invoicePaymentStatus(row.original)} />
      ),
    },
    {
      id: "remaining",
      header: () => <div className="text-right">Outstanding / Total</div>,
      cell: ({ row }) => {
        const remaining = invoiceRemainingCents(row.original)
        return (
          <div className="flex flex-col items-end tabular-nums">
            <span
              className={cn(
                "font-semibold",
                remaining > 0n ? "text-primary" : "text-muted-foreground"
              )}
            >
              {rupiah(centsToDecimal(remaining))}
            </span>
            <span className="text-xs text-muted-foreground">
              of {rupiah(row.original.total_amount)}
            </span>
          </div>
        )
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const remaining = invoiceRemainingCents(row.original)
        const order = lookups.orderForInvoice(row.original)
        return (
          <div className="flex flex-nowrap items-center justify-end gap-1.5 whitespace-nowrap">
            {canFinance && remaining > 0n && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setReceiptTarget(row.original)}
              >
                <Wallet aria-hidden data-icon="inline-start" />
                Receipt
              </Button>
            )}
            {order && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenSalesOrder(order.id)}
              >
                SO <ArrowUpRight aria-hidden data-icon="inline-end" />
              </Button>
            )}
          </div>
        )
      },
    },
  ]

  return (
    <>
      <ErrorMessage error={query.error} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Total invoiced
          </span>
          <span className="text-xl font-semibold tracking-tight tabular-nums">
            {rupiah(centsToDecimal(summary.invoiced))}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Collected
          </span>
          <span className="text-xl font-semibold tracking-tight text-success-foreground tabular-nums">
            {rupiah(centsToDecimal(summary.collected))}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Outstanding balance
          </span>
          <span className="text-xl font-semibold tracking-tight text-primary tabular-nums">
            {rupiah(centsToDecimal(summary.outstanding))}
          </span>
        </div>
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>AR Invoices</CardTitle>
            <CardDescription>
              {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
              {query.data
                ? `${meta.total.toLocaleString("en-US")} ${meta.total === 1 ? "invoice" : "invoices"}`
                : "Accounts receivable invoices for the active PT"}
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-56">
                <InputGroupInput
                  type="search"
                  aria-label="Search AR invoice, DO, SO, or customer"
                  placeholder="Search invoice or buyer…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter by payment status"
                className="w-40"
                value={statusFilter}
                options={[
                  { value: "all", label: "All statuses" },
                  { value: "UNPAID", label: "Unpaid" },
                  { value: "PARTIAL", label: "Partially paid" },
                  { value: "PAID", label: "Paid" },
                ]}
                onChange={(value) => setStatusFilter(value || "all")}
              />
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch("")
                    setStatusFilter("all")
                  }}
                >
                  <X aria-hidden data-icon="inline-start" />
                  Clear
                </Button>
              )}
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      size="icon"
                      variant="outline"
                      disabled={query.isFetching}
                      onClick={() => void query.refetch()}
                      aria-label="Refresh AR invoices"
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(query.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Refresh AR invoices</TooltipContent>
              </Tooltip>
              {canFinance && (
                <Button
                  onClick={() => setIssueOpen(true)}
                  disabled={lookups.pendingShipments.length === 0}
                >
                  <Plus aria-hidden data-icon="inline-start" />
                  Issue AR invoice
                </Button>
              )}
            </div>
          </CardAction>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={rows}
            columns={columns}
            loading={query.isPending}
            onRowClick={(row) => {
              const order = lookups.orderForInvoice(row)
              if (order) onOpenSalesOrder(order.id)
            }}
          />
          {!query.isPending && rows.length === 0 && (
            <EmptyState
              icon={Invoice}
              title={hasFilters ? "No matching AR invoices" : "No AR invoices yet"}
              description={
                hasFilters
                  ? "Try clearing your search or status filter."
                  : "Issue an AR invoice after a Delivery Order is recorded (and not returned)."
              }
              action={
                hasFilters ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch("")
                      setStatusFilter("all")
                    }}
                  >
                    Reset filters
                  </Button>
                ) : canFinance && lookups.pendingShipments.length > 0 ? (
                  <Button onClick={() => setIssueOpen(true)}>
                    <Plus aria-hidden data-icon="inline-start" />
                    Issue AR invoice
                  </Button>
                ) : undefined
              }
            />
          )}
        </CardContent>
        {query.data && meta.last_page > 1 && (
          <CardFooter className="justify-end">
            <Pagination
              page={page}
              lastPage={meta.last_page}
              change={setPage}
            />
          </CardFooter>
        )}
      </Card>

      <CreateSalesInvoiceDialog
        unit={unit}
        open={issueOpen}
        onOpenChange={setIssueOpen}
        pendingShipments={lookups.pendingShipments}
        shipmentLabel={shipmentLabel}
      />
      <CreatePaymentReceiptDialog
        unit={unit}
        open={Boolean(receiptTarget)}
        onOpenChange={(open) => {
          if (!open) setReceiptTarget(null)
        }}
        presetInvoice={receiptTarget}
        invoiceLabel={invoiceLabel}
      />
    </>
  )
}
