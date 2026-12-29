import { useMemo, useState } from "react"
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
} from "reicon-react"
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
import { ConvertIntercompanyPoDialog } from "./O2cDialogs"
import { SalesOrderDetail } from "./SalesOrderDetail"
import { SalesOrderForm } from "./SalesOrderForm"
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
}: {
  unit: number
  unitInfo?: BusinessUnit
  role: Role
  initialSelected?: number | null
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
  const master = useMasterData(unit, creating)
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
      if (statusFilter !== "all" && status !== statusFilter) return false
      if (!term) return true
      const customer = lookups.customerName(order.customer_id).toLowerCase()
      return (
        (order.number ?? "").toLowerCase().includes(term) ||
        customer.includes(term)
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
        <div className="flex flex-col">
          <span className="font-semibold">{row.original.number}</span>
          {row.original.purchase_order_id !== null && (
            <span className="text-xs text-muted-foreground">
              From intercompany PO #{row.original.purchase_order_id}
            </span>
          )}
        </div>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-2">
          <span>{lookups.customerName(row.original.customer_id)}</span>
          {row.original.purchase_order_id !== null && (
            <Badge variant="intercompany">Intercompany</Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "date",
      header: "Date",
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
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelected(row.original.id)}
          >
            Open <ArrowUpRight aria-hidden data-icon="inline-end" />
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
          Back to list
        </Button>
        <ErrorMessage error={master.error ?? lookups.queries.customers.error} />
        {(master.isPending || lookups.queries.customers.isPending) && (
          <WorkspaceLoading label="Loading sales order options…" />
        )}
        {master.data && lookups.queries.customers.data && (
          <SalesOrderForm
            unit={unit}
            master={master.data}
            customers={lookups.lists.customers}
            onSaved={(id) => {
              setCreating(false)
              setSelected(id)
            }}
          />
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

    return (
      <>
        <Button
          className="self-start"
          variant="outline"
          onClick={() => setSelected(null)}
        >
          <ArrowLeft aria-hidden data-icon="inline-start" />
          Back to list
        </Button>
        <ErrorMessage error={detail.error} />
        {detail.isPending && (
          <WorkspaceLoading label="Loading sales order…" />
        )}
        {order && (
          <SalesOrderDetail
            unit={unit}
            unitInfo={unitInfo}
            role={role}
            order={order}
            customerName={lookups.customerName(order.customer_id)}
            shipment={shipment}
            salesReturn={salesReturn}
            invoice={invoice}
            receipts={receipts}
            status={lookups.orderStatus(order.id)}
          />
        )}
      </>
    )
  }

  return (
    <>
      <ErrorMessage error={query.error} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === "OPEN" ? "all" : "OPEN"))
          }
          className={cn(
            "flex flex-col gap-1 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/40",
            statusFilter === "OPEN" && "border-primary bg-secondary/40"
          )}
        >
          <span className="text-xs font-medium text-muted-foreground">
            Open (to deliver)
          </span>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {pipeline.open.toLocaleString("en-US")}
          </span>
        </button>
        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) =>
              prev === "DELIVERED" ? "all" : "DELIVERED"
            )
          }
          className={cn(
            "flex flex-col gap-1 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/40",
            statusFilter === "DELIVERED" && "border-primary bg-secondary/40"
          )}
        >
          <span className="text-xs font-medium text-muted-foreground">
            Delivered (to invoice)
          </span>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {pipeline.delivered.toLocaleString("en-US")}
          </span>
        </button>
        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) =>
              prev === "INVOICED" ? "all" : "INVOICED"
            )
          }
          className={cn(
            "flex flex-col gap-1 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/40",
            statusFilter === "INVOICED" && "border-primary bg-secondary/40"
          )}
        >
          <span className="text-xs font-medium text-muted-foreground">
            Invoiced / collecting
          </span>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {pipeline.collecting.toLocaleString("en-US")}
          </span>
        </button>
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Active SO value
          </span>
          <span className="truncate text-lg font-semibold tracking-tight text-primary tabular-nums sm:text-xl">
            {rupiah(centsToDecimal(pipeline.totalValue))}
          </span>
        </div>
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Sales Orders</CardTitle>
            <CardDescription>
              {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
              {query.data
                ? `${meta.total.toLocaleString("en-US")} ${meta.total === 1 ? "order" : "orders"} · Click any row to open`
                : "Sales orders for the active business unit"}
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-56">
                <InputGroupInput
                  type="search"
                  aria-label="Search SO number or customer"
                  placeholder="Search SO or customer…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter by status"
                className="w-40"
                value={statusFilter}
                options={[
                  { value: "all", label: "All statuses" },
                  { value: "OPEN", label: "Open" },
                  { value: "DELIVERED", label: "Delivered" },
                  { value: "INVOICED", label: "Invoiced" },
                  { value: "PARTIAL", label: "Partially paid" },
                  { value: "PAID", label: "Paid" },
                  { value: "RETURNED", label: "Returned" },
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
                      aria-label="Refresh sales orders"
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(query.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Refresh sales orders</TooltipContent>
              </Tooltip>
              {canCreate && (
                <>
                  <Button
                    variant="outline"
                    onClick={() => setConvertOpen(true)}
                  >
                    <ArrowSwapHorizontal aria-hidden data-icon="inline-start" />
                    Convert PO
                  </Button>
                  <Button onClick={() => setCreating(true)}>
                    <Plus aria-hidden data-icon="inline-start" />
                    New sales order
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
                hasFilters ? "No matching sales orders" : "No sales orders yet"
              }
              description={
                hasFilters
                  ? "Try clearing your search or selecting another status."
                  : "Create an external Sales Order or convert an approved intercompany PO to get started."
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
                      Convert intercompany PO
                    </Button>
                    <Button onClick={() => setCreating(true)}>
                      <Plus aria-hidden data-icon="inline-start" />
                      New sales order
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

      <ConvertIntercompanyPoDialog
        unit={unit}
        open={convertOpen}
        onOpenChange={setConvertOpen}
        convertedPoIds={convertedPoIds}
        onConverted={(salesOrderId) => setSelected(salesOrderId)}
      />
    </>
  )
}
