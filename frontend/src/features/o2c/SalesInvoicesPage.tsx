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
} from "@/components/icons"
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
import { MetricCard } from "@/components/layout/MetricCard"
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
      return (
        (invoice.number ?? "").toLowerCase().includes(term) ||
        (invoice.tax_invoice_number ?? "").toLowerCase().includes(term) ||
        (shipment?.number ?? "").toLowerCase().includes(term) ||
        (order?.number ?? "").toLowerCase().includes(term) ||
        (order ? lookups.customerMatches(order.customer_id, term) : false)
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
      header: "Invoice AR",
      cell: ({ row }) => {
        const shipment = lookups.shipmentById.get(row.original.shipment_id)
        const order = lookups.orderForInvoice(row.original)
        const refParts = [
          order?.number,
          shipment?.number ?? `DO #${row.original.shipment_id}`,
        ].filter(Boolean)
        return (
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold tabular-nums">
              {row.original.number}
            </span>
            <span className="text-xs leading-4 text-muted-foreground tabular-nums">
              {refParts.join(" · ")}
            </span>
          </div>
        )
      },
    },
    {
      id: "customer",
      header: "Pelanggan",
      cell: ({ row }) => {
        const order = lookups.orderForInvoice(row.original)
        return (
          <span className="block max-w-44 whitespace-normal">
            {order ? lookups.customerName(order.customer_id) : "-"}
          </span>
        )
      },
    },
    {
      id: "vat",
      header: "Faktur Pajak / PPN",
      cell: ({ row }) => {
        const inv = row.original
        const hasTax = inv.tax_amount !== null && inv.tax_amount !== undefined
        return (
          <div
            className="flex flex-col gap-0.5 text-xs leading-4 tabular-nums"
            title={
              hasTax
                ? `DPP ${rupiah(inv.dpp)} · PPN ${rupiah(inv.tax_amount)}`
                : undefined
            }
          >
            <span className="font-medium text-foreground">
              {inv.tax_invoice_number || "—"}
            </span>
            <span className="text-muted-foreground">
              {hasTax ? `PPN ${rupiah(inv.tax_amount)}` : "Belum diklasifikasi"}
            </span>
          </div>
        )
      },
    },
    {
      accessorKey: "due_date",
      header: "Jatuh Tempo",
      cell: ({ row }) => {
        const status = invoicePaymentStatus(row.original)
        if (status === "PAID") {
          return (
            <span className="text-sm text-muted-foreground tabular-nums">
              {tanggal(row.original.due_date)}
            </span>
          )
        }
        return (
          <DueDateBadge
            bucket={dueBucket(row.original.due_date)}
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
      header: () => <div className="text-right">Sisa / Total</div>,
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
              dari {rupiah(row.original.total_amount)}
            </span>
          </div>
        )
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => {
        const remaining = invoiceRemainingCents(row.original)
        const order = lookups.orderForInvoice(row.original)
        return (
          <div className="flex flex-nowrap items-center justify-end gap-1.5 whitespace-nowrap">
            {canFinance && remaining > 0n && (
              <Button
                size="sm"
                variant="outline"
                aria-label="Catat Pembayaran"
                onClick={() => setReceiptTarget(row.original)}
              >
                <Wallet aria-hidden data-icon="inline-start" />
                Bayar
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
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          loading={query.isPending}
          label="Total ditagihkan"
          value={rupiah(centsToDecimal(summary.invoiced))}
          size="compact"
        />
        <MetricCard
          loading={query.isPending}
          label="Tertagih"
          value={rupiah(centsToDecimal(summary.collected))}
          tone="success"
          size="compact"
        />
        <MetricCard
          loading={query.isPending}
          label="Sisa tagihan"
          value={rupiah(centsToDecimal(summary.outstanding))}
          tone="primary"
          size="compact"
        />
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Invoice AR</CardTitle>
            <CardDescription>
              {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
              {query.data
                ? `${meta.total.toLocaleString("id-ID")} invoice`
                : "Invoice piutang (AR) untuk PT aktif"}
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-64">
                <InputGroupInput
                  type="search"
                  aria-label="Cari invoice AR, DO, SO, atau pelanggan"
                  placeholder="Cari invoice atau pelanggan…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter berdasarkan status pembayaran"
                className="w-40"
                value={statusFilter}
                options={[
                  { value: "all", label: "Semua status" },
                  { value: "UNPAID", label: "Belum Dibayar" },
                  { value: "PARTIAL", label: "Dibayar Sebagian" },
                  { value: "PAID", label: "Lunas" },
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
                  Reset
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
                      aria-label="Muat ulang invoice AR"
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(query.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Muat ulang invoice AR</TooltipContent>
              </Tooltip>
              {canFinance && (
                <Button
                  onClick={() => setIssueOpen(true)}
                  disabled={lookups.pendingShipments.length === 0}
                >
                  <Plus aria-hidden data-icon="inline-start" />
                  Terbitkan Invoice AR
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
              title={
                hasFilters
                  ? "Tidak ada invoice AR yang cocok"
                  : "Belum ada invoice AR"
              }
              description={
                hasFilters
                  ? "Coba hapus pencarian atau filter status."
                  : "Terbitkan invoice AR setelah pengiriman (DO) dicatat dan tidak diretur."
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
                    Reset filter
                  </Button>
                ) : canFinance && lookups.pendingShipments.length > 0 ? (
                  <Button onClick={() => setIssueOpen(true)}>
                    <Plus aria-hidden data-icon="inline-start" />
                    Terbitkan Invoice AR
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
