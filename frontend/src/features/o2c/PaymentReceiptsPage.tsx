import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { ArrowUpRight, Plus, Refresh, Search, Wallet, X } from "reicon-react"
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
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { rupiah, tanggal } from "@/utils/format"
import { CreatePaymentReceiptDialog } from "./O2cDialogs"
import {
  canOperateArFinance,
  centsToDecimal,
  paginatedItems,
  paginatedMeta,
  type PaymentReceipt,
  type SalesInvoice,
  toCents,
  useO2cList,
  useO2cLookups,
} from "./queries"

export function PaymentReceiptsPage({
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
  const [createOpen, setCreateOpen] = useState(false)

  const query = useO2cList<PaymentReceipt>(unit, "/payment-receipts", page)
  const lookups = useO2cLookups(unit)
  const canFinance = canOperateArFinance(role)

  function invoiceLabel(invoice: SalesInvoice) {
    const order = lookups.orderForInvoice(invoice)
    if (!order) return `DO #${invoice.shipment_id}`
    return `${order.number} · ${lookups.customerName(order.customer_id)}`
  }

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return paginatedItems(query.data).filter((receipt) => {
      if (!term) return true
      const invoice = lookups.invoiceById.get(receipt.sales_invoice_id)
      const order = invoice ? lookups.orderForInvoice(invoice) : undefined
      const customer = order
        ? lookups.customerName(order.customer_id).toLowerCase()
        : ""
      return (
        (receipt.number ?? "").toLowerCase().includes(term) ||
        (invoice?.number ?? "").toLowerCase().includes(term) ||
        (order?.number ?? "").toLowerCase().includes(term) ||
        customer.includes(term)
      )
    })
  }, [query.data, search, lookups])

  const meta = paginatedMeta(query.data)

  const pageTotalCents = useMemo(
    () => rows.reduce((sum, item) => sum + toCents(item.amount), 0n),
    [rows]
  )

  const columns: ColumnDef<PaymentReceipt>[] = [
    {
      accessorKey: "number",
      header: "Receipt (RC)",
      cell: ({ row }) => (
        <span className="font-semibold">{row.original.number}</span>
      ),
    },
    {
      id: "invoice",
      header: "AR Invoice / SO",
      cell: ({ row }) => {
        const invoice = lookups.invoiceById.get(row.original.sales_invoice_id)
        const order = invoice ? lookups.orderForInvoice(invoice) : undefined
        return (
          <div className="flex flex-col">
            <span className="font-medium">
              {invoice?.number ?? `AR #${row.original.sales_invoice_id}`}
            </span>
            {order && (
              <span className="text-xs text-muted-foreground">
                {order.number}
              </span>
            )}
          </div>
        )
      },
    },
    {
      id: "customer",
      header: "Customer",
      cell: ({ row }) => {
        const invoice = lookups.invoiceById.get(row.original.sales_invoice_id)
        const order = invoice ? lookups.orderForInvoice(invoice) : undefined
        return order ? lookups.customerName(order.customer_id) : "-"
      },
    },
    {
      accessorKey: "date",
      header: "Payment date",
      cell: ({ row }) => tanggal(row.original.date),
    },
    {
      id: "amount",
      header: () => <div className="text-right">Amount received</div>,
      cell: ({ row }) => (
        <div className="text-right font-semibold tabular-nums">
          {rupiah(row.original.amount)}
        </div>
      ),
    },
    {
      id: "actions",
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const invoice = lookups.invoiceById.get(row.original.sales_invoice_id)
        const order = invoice ? lookups.orderForInvoice(invoice) : undefined
        if (!order) return null
        return (
          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpenSalesOrder(order.id)}
            >
              SO <ArrowUpRight aria-hidden data-icon="inline-end" />
            </Button>
          </div>
        )
      },
    },
  ]

  const hasFilters = Boolean(search.trim())

  const summary = useMemo(() => {
    const totalReceived = lookups.lists.receipts.reduce(
      (sum, item) => sum + toCents(item.amount),
      0n
    )
    const remainingOpen = lookups.openInvoices.reduce(
      (sum, inv) => sum + toCents(inv.total_amount) - toCents(inv.paid_amount),
      0n
    )
    return {
      count: lookups.lists.receipts.length,
      totalReceived,
      openCount: lookups.openInvoices.length,
      remainingOpen: remainingOpen > 0n ? remainingOpen : 0n,
    }
  }, [lookups.lists.receipts, lookups.openInvoices])

  return (
    <>
      <ErrorMessage error={query.error} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Receipts recorded
          </span>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {summary.count.toLocaleString("en-US")}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Total collected
          </span>
          <span className="text-xl font-semibold tracking-tight text-success-foreground tabular-nums">
            {rupiah(centsToDecimal(summary.totalReceived))}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Remaining open AR ({summary.openCount})
          </span>
          <span className="text-xl font-semibold tracking-tight text-primary tabular-nums">
            {rupiah(centsToDecimal(summary.remainingOpen))}
          </span>
        </div>
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Payment Receipts</CardTitle>
            <CardDescription>
              {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
              {query.data
                ? `${meta.total.toLocaleString("en-US")} ${meta.total === 1 ? "receipt" : "receipts"} · Shown total ${rupiah(centsToDecimal(pageTotalCents))}`
                : "Customer payment receipts for the active PT"}
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-56">
                <InputGroupInput
                  type="search"
                  aria-label="Search receipt, AR invoice, or customer"
                  placeholder="Search receipt or buyer…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSearch("")}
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
                      aria-label="Refresh receipts"
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(query.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Refresh receipts</TooltipContent>
              </Tooltip>
              {canFinance && (
                <Button
                  onClick={() => setCreateOpen(true)}
                  disabled={lookups.openInvoices.length === 0}
                >
                  <Plus aria-hidden data-icon="inline-start" />
                  Record receipt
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
              const invoice = lookups.invoiceById.get(row.sales_invoice_id)
              const order = invoice ? lookups.orderForInvoice(invoice) : undefined
              if (order) onOpenSalesOrder(order.id)
            }}
          />
          {!query.isPending && rows.length === 0 && (
            <EmptyState
              icon={Wallet}
              title={
                hasFilters
                  ? "No matching payment receipts"
                  : "No payment receipts yet"
              }
              description={
                hasFilters
                  ? "Try clearing your search query."
                  : "Record partial or full customer payments against open AR invoices."
              }
              action={
                hasFilters ? (
                  <Button variant="outline" onClick={() => setSearch("")}>
                    Reset filters
                  </Button>
                ) : canFinance && lookups.openInvoices.length > 0 ? (
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus aria-hidden data-icon="inline-start" />
                    Record receipt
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

      <CreatePaymentReceiptDialog
        unit={unit}
        open={createOpen}
        onOpenChange={setCreateOpen}
        openInvoices={lookups.openInvoices}
        invoiceLabel={invoiceLabel}
      />
    </>
  )
}
