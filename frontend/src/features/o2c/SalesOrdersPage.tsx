import { lazy, Suspense, useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import {
  ArrowLeft,
  ArrowSwapHorizontal,
  ArrowUpRight,
  Plus,
  Refresh,
  Search,
  ShoppingBag,
  X,
} from "@/components/icons"
import { Badge } from "@/components/ui/badge"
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
import { StatusBadge } from "@/components/layout/StatusBadge"
import { WorkspaceLoading } from "@/components/layout/WorkspaceLoading"
import { useMasterData } from "@/features/master-data/queries"
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { rupiah, tanggal } from "@/utils/format"
const ConvertIntercompanyPoDialog = lazy(() =>
  import("./O2cDialogs").then((module) => ({
    default: module.ConvertIntercompanyPoDialog,
  }))
)
const SalesOrderDetail = lazy(() =>
  import("./SalesOrderDetail").then((module) => ({
    default: module.SalesOrderDetail,
  }))
)
const SalesOrderForm = lazy(() =>
  import("./SalesOrderForm").then((module) => ({
    default: module.SalesOrderForm,
  }))
)
import {
  canOperateSales,
  centsToDecimal,
  paginatedItems,
  paginatedMeta,
  type SalesOrder,
  toCents,
  useO2cList,
  useO2cLookups,
  useSalesOrderDetail,
} from "./queries"

export function SalesOrdersPage({
  unit,
  unitInfo,
  role,
  initialSelected = null,
  onOpenCustomerPo,
}: {
  unit: number
  unitInfo?: BusinessUnit
  role: Role
  initialSelected?: number | null
  onOpenCustomerPo?: (customerPoId: number) => void
}) {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number | null>(initialSelected)
  const [creating, setCreating] = useState(false)
  const [convertOpen, setConvertOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")

  const query = useO2cList<SalesOrder>(unit, "/sales-orders", page)
  const lookups = useO2cLookups(unit)
  const detail = useSalesOrderDetail(unit, selected, selected !== null)
  const master = useMasterData(unit, creating, "sales")
  const canCreate = canOperateSales(role)

  const convertedPoIds = useMemo(() => {
    const ids = new Set<number>()
    for (const order of lookups.lists.orders) {
      if (order.purchase_order_id !== null) ids.add(order.purchase_order_id)
    }
    return ids
  }, [lookups.lists.orders])

  const pipeline = useMemo(() => {
    let open = 0
    let delivered = 0
    let collecting = 0
    let totalValue = 0n
    for (const order of lookups.lists.orders) {
      const status = lookups.orderStatus(order.id)
      if (status === "OPEN") open += 1
      else if (status === "DELIVERED") delivered += 1
      else if (status === "INVOICED" || status === "PARTIAL") collecting += 1
      if (status !== "RETURNED") totalValue += toCents(order.total_amount)
    }
    return { open, delivered, collecting, totalValue }
  }, [lookups])

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return paginatedItems(query.data).filter((order) => {
      const status = lookups.orderStatus(order.id)
      if (statusFilter === "COLLECTING") {
        if (status !== "INVOICED" && status !== "PARTIAL") return false
      } else if (statusFilter !== "all" && status !== statusFilter) {
        return false
      }
      if (!term) return true
      const customerPo = order.customer_purchase_order_id
        ? lookups.customerPoById.get(order.customer_purchase_order_id)
        : undefined
      const customerPoNumber =
        order.customer_po_number ?? customerPo?.po_number ?? ""
      const intercompanyPoNumber = order.intercompany_po_number ?? ""
      return (
        (order.number ?? "").toLowerCase().includes(term) ||
        lookups.customerMatches(order.customer_id, term) ||
        customerPoNumber.toLowerCase().includes(term) ||
        intercompanyPoNumber.toLowerCase().includes(term)
      )
    })
  }, [query.data, search, statusFilter, lookups])

  const meta = paginatedMeta(query.data)

  const hasFilters = Boolean(search.trim()) || statusFilter !== "all"

  const columns: ColumnDef<SalesOrder>[] = [
    {
      accessorKey: "number",
      header: "Sales Order",
      cell: ({ row }) => (
        <span className="tabular-nums font-semibold">{row.original.number}</span>
      ),
    },
    {
      id: "customer",
      header: "Pelanggan",
      cell: ({ row }) => (
        <span className="block max-w-48 whitespace-normal">
          {lookups.customerName(row.original.customer_id)}
        </span>
      ),
    },
    {
      id: "po_reference",
      header: "Referensi PO",
      cell: ({ row }) => {
        const customerPoId = row.original.customer_purchase_order_id
        const customerPo = customerPoId
          ? lookups.customerPoById.get(customerPoId)
          : undefined
        const customerPoNumber =
          row.original.customer_po_number ??
          customerPo?.po_number ??
          (customerPoId != null ? `#${customerPoId}` : null)

        if (customerPoId != null && customerPoNumber) {
          return (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">PO Pelanggan</Badge>
              {onOpenCustomerPo ? (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="tabular-nums h-auto p-0 text-xs font-semibold"
                  onClick={(event) => {
                    event.stopPropagation()
                    onOpenCustomerPo(customerPoId)
                  }}
                >
                  {customerPoNumber}
                  <ArrowUpRight aria-hidden className="size-3.5" />
                </Button>
              ) : (
                <span className="tabular-nums text-xs font-semibold text-foreground">
                  {customerPoNumber}
                </span>
              )}
            </div>
          )
        }

        if (row.original.purchase_order_id !== null) {
          return (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="intercompany">Intercompany</Badge>
              <span className="tabular-nums text-xs font-medium text-muted-foreground">
                {row.original.intercompany_po_number ??
                  `PO #${row.original.purchase_order_id}`}
              </span>
            </div>
          )
        }

        return <Badge variant="outline">SO Manual (Tanpa PO)</Badge>
      },
    },
    {
      accessorKey: "date",
      header: "Tanggal",
      cell: ({ row }) => tanggal(row.original.date),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <StatusBadge status={lookups.orderStatus(row.original.id)} />
      ),
    },
    {
      id: "total",
      header: () => <div className="text-right">Total</div>,
      cell: ({ row }) => (
        <div className="text-right font-medium tabular-nums">
          {rupiah(row.original.total_amount)}
        </div>
      ),
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelected(row.original.id)}
          >
            Buka <ArrowUpRight aria-hidden data-icon="inline-end" />
          </Button>
        </div>
      ),
    },
  ]

  if (creating) {
    return (
      <>
        <Button
          className="self-start"
          variant="outline"
          onClick={() => setCreating(false)}
        >
          <ArrowLeft aria-hidden data-icon="inline-start" />
          Kembali ke daftar
        </Button>
        <ErrorMessage error={master.error ?? lookups.queries.customers.error} />
        {(master.isPending || lookups.queries.customers.isPending) && (
          <WorkspaceLoading variant="form" label="Memuat opsi Sales Order…" />
        )}
        {master.data && lookups.queries.customers.data && (
          <Suspense
            fallback={
              <WorkspaceLoading
                variant="form"
                label="Memuat formulir Sales Order…"
              />
            }
          >
            <SalesOrderForm
              unit={unit}
              master={master.data}
              customers={lookups.lists.customers}
              overdueInvoicesByCustomerId={lookups.overdueInvoicesByCustomerId}
              onOpenCustomerPo={onOpenCustomerPo}
              onSaved={(id) => {
                setCreating(false)
                setSelected(id)
              }}
            />
          </Suspense>
        )}
      </>
    )
  }

  if (selected !== null) {
    const rawOrder = detail.data?.data
    const order = rawOrder && !Array.isArray(rawOrder) ? rawOrder : undefined
    const shipment = order ? lookups.shipmentByOrderId.get(order.id) : undefined
    const salesReturn = shipment
      ? lookups.returnByShipmentId.get(shipment.id)
      : undefined
    const invoice = shipment
      ? lookups.invoiceByShipmentId.get(shipment.id)
      : undefined
    const receipts = invoice
      ? (lookups.receiptsByInvoiceId.get(invoice.id) ?? [])
      : []

    const customerPo =
      order && order.customer_purchase_order_id != null
        ? lookups.customerPoById.get(order.customer_purchase_order_id)
        : undefined

    return (
      <>
        <Button
          className="self-start"
          variant="outline"
          onClick={() => setSelected(null)}
        >
          <ArrowLeft aria-hidden data-icon="inline-start" />
          Kembali ke daftar
        </Button>
        <ErrorMessage error={detail.error} />
        {detail.isPending && (
          <WorkspaceLoading variant="detail" label="Memuat Sales Order…" />
        )}
        {order && (
          <Suspense
            fallback={
              <WorkspaceLoading variant="detail" label="Memuat Sales Order…" />
            }
          >
            <SalesOrderDetail
              unit={unit}
              unitInfo={unitInfo}
              role={role}
              order={order}
              customerName={lookups.customerName(order.customer_id)}
              customerPo={customerPo}
              onOpenCustomerPo={onOpenCustomerPo}
              shipment={shipment}
              salesReturn={salesReturn}
              invoice={invoice}
              receipts={receipts}
              status={lookups.orderStatus(order.id)}
            />
          </Suspense>
        )}
      </>
    )
  }

  return (
    <>
      <ErrorMessage error={query.error} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard
          loading={query.isPending}
          label="Terbuka (perlu dikirim)"
          value={pipeline.open.toLocaleString("id-ID")}
          active={statusFilter === "OPEN"}
          onClick={() =>
            setStatusFilter((prev) => (prev === "OPEN" ? "all" : "OPEN"))
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Terkirim (belum ditagih)"
          value={pipeline.delivered.toLocaleString("id-ID")}
          active={statusFilter === "DELIVERED"}
          onClick={() =>
            setStatusFilter((prev) =>
              prev === "DELIVERED" ? "all" : "DELIVERED"
            )
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Dalam penagihan"
          value={pipeline.collecting.toLocaleString("id-ID")}
          active={statusFilter === "COLLECTING"}
          onClick={() =>
            setStatusFilter((prev) =>
              prev === "COLLECTING" ? "all" : "COLLECTING"
            )
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Nilai SO aktif"
          value={rupiah(centsToDecimal(pipeline.totalValue))}
          tone="primary"
          size="compact"
        />
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Daftar Sales Order</CardTitle>
            <CardDescription>
              {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
              {query.data
                ? `${meta.total.toLocaleString("id-ID")} pesanan`
                : "Pesanan PT aktif"}
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-64">
                <InputGroupInput
                  type="search"
                  aria-label="Cari nomor SO, PO pelanggan, atau pelanggan"
                  placeholder="Cari SO, PO, pelanggan…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter berdasarkan status"
                className="w-40"
                value={statusFilter}
                options={[
                  { value: "all", label: "Semua status" },
                  { value: "OPEN", label: "Terbuka" },
                  { value: "DELIVERED", label: "Terkirim" },
                  { value: "COLLECTING", label: "Dalam Penagihan" },
                  { value: "INVOICED", label: "Sudah Ditagih" },
                  { value: "PARTIAL", label: "Dibayar Sebagian" },
                  { value: "PAID", label: "Lunas" },
                  { value: "RETURNED", label: "Diretur" },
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
                      aria-label="Muat ulang Sales Order"
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(query.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Muat ulang Sales Order</TooltipContent>
              </Tooltip>
              {canCreate && (
                <>
                  <Button
                    variant="outline"
                    onClick={() => setConvertOpen(true)}
                  >
                    <ArrowSwapHorizontal aria-hidden data-icon="inline-start" />
                    Konversi PO Intercompany
                  </Button>
                  <Button onClick={() => setCreating(true)}>
                    <Plus aria-hidden data-icon="inline-start" />
                    Buat Sales Order
                  </Button>
                </>
              )}
            </div>
          </CardAction>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={rows}
            columns={columns}
            loading={query.isPending}
            onRowClick={(row) => setSelected(row.id)}
          />
          {!query.isPending && rows.length === 0 && (
            <EmptyState
              icon={ShoppingBag}
              title={
                hasFilters
                  ? "Tidak ada Sales Order yang cocok"
                  : "Belum ada Sales Order"
              }
              description={
                hasFilters
                  ? "Coba hapus pencarian atau pilih status lain."
                  : "Konversi PO Pelanggan atau PO Intercompany yang sudah masuk, atau buat SO Manual tanpa PO."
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
                ) : canCreate ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setConvertOpen(true)}
                    >
                      <ArrowSwapHorizontal
                        aria-hidden
                        data-icon="inline-start"
                      />
                      Konversi PO Intercompany
                    </Button>
                    <Button onClick={() => setCreating(true)}>
                      <Plus aria-hidden data-icon="inline-start" />
                      Buat Sales Order
                    </Button>
                  </div>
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

      {convertOpen && (
        <Suspense fallback={null}>
          <ConvertIntercompanyPoDialog
            unit={unit}
            open={convertOpen}
            onOpenChange={setConvertOpen}
            convertedPoIds={convertedPoIds}
            onConverted={(salesOrderId) => setSelected(salesOrderId)}
          />
        </Suspense>
      )}
    </>
  )
}
