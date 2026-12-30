import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { ArrowUpRight, Plus, Refresh, Search, Wallet, X } from "@/components/icons"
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
      return (
        (receipt.number ?? "").toLowerCase().includes(term) ||
        (invoice?.number ?? "").toLowerCase().includes(term) ||
        (order?.number ?? "").toLowerCase().includes(term) ||
        (order ? lookups.customerMatches(order.customer_id, term) : false)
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
      header: "Bukti Pembayaran (RC)",
      cell: ({ row }) => (
        <span className="font-semibold">{row.original.number}</span>
      ),
    },
    {
      id: "invoice",
      header: "Invoice AR / SO",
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
      header: "Pelanggan",
      cell: ({ row }) => {
        const invoice = lookups.invoiceById.get(row.original.sales_invoice_id)
        const order = invoice ? lookups.orderForInvoice(invoice) : undefined
        return order ? lookups.customerName(order.customer_id) : "-"
      },
    },
    {
      accessorKey: "date",
      header: "Tanggal Pembayaran",
      cell: ({ row }) => tanggal(row.original.date),
    },
    {
      id: "amount",
      header: () => <div className="text-right">Nominal Diterima</div>,
      cell: ({ row }) => (
        <div className="text-right font-semibold tabular-nums">
          {rupiah(row.original.amount)}
        </div>
      ),
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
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
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          loading={query.isPending}
          label="Pembayaran tercatat"
          value={summary.count.toLocaleString("id-ID")}
        />
        <MetricCard
          loading={query.isPending}
          label="Total diterima"
          value={rupiah(centsToDecimal(summary.totalReceived))}
          tone="success"
          size="compact"
        />
        <MetricCard
          loading={query.isPending}
          label={`Sisa piutang terbuka (${summary.openCount})`}
          value={rupiah(centsToDecimal(summary.remainingOpen))}
          tone="primary"
          size="compact"
        />
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Penerimaan pembayaran</CardTitle>
            <CardDescription>
              {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
              {query.data
                ? `${meta.total.toLocaleString("id-ID")} bukti pembayaran · Total tampil ${rupiah(centsToDecimal(pageTotalCents))}`
                : "Penerimaan pembayaran pelanggan untuk PT aktif"}
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-64">
                <InputGroupInput
                  type="search"
                  aria-label="Cari bukti pembayaran, invoice AR, atau pelanggan"
                  placeholder="Cari bukti bayar, pelanggan…"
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
                  Hapus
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
                      aria-label="Muat ulang penerimaan pembayaran"
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(query.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Muat ulang penerimaan pembayaran</TooltipContent>
              </Tooltip>
              {canFinance && (
                <Button
                  onClick={() => setCreateOpen(true)}
                  disabled={lookups.openInvoices.length === 0}
                >
                  <Plus aria-hidden data-icon="inline-start" />
                  Catat Pembayaran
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
                  ? "Tidak ada bukti pembayaran yang cocok"
                  : "Belum ada penerimaan pembayaran"
              }
              description={
                hasFilters
                  ? "Coba hapus kata pencarian."
                  : "Catat pembayaran sebagian atau penuh dari pelanggan atas invoice AR yang terbuka."
              }
              action={
                hasFilters ? (
                  <Button variant="outline" onClick={() => setSearch("")}>
                    Reset filter
                  </Button>
                ) : canFinance && lookups.openInvoices.length > 0 ? (
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus aria-hidden data-icon="inline-start" />
                    Catat Pembayaran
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
