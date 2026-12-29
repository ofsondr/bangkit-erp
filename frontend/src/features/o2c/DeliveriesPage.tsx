import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import {
  ArrowUpRight,
  Invoice,
  Plus,
  Refresh,
  Search,
  Truck,
  Undo,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { tanggal } from "@/utils/format"
import {
  CreateDeliveryDialog,
  CreateReturnDialog,
  CreateSalesInvoiceDialog,
} from "./O2cDialogs"
import {
  canOperateArFinance,
  canOperateSales,
  paginatedItems,
  paginatedMeta,
  type SalesReturn,
  type Shipment,
  useO2cList,
  useO2cLookups,
} from "./queries"

export function DeliveriesPage({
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
  const [tab, setTab] = useState<"deliveries" | "returns">("deliveries")
  const [deliveryPage, setDeliveryPage] = useState(1)
  const [returnPage, setReturnPage] = useState(1)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")

  const [deliveryOpen, setDeliveryOpen] = useState(false)
  const [returnTarget, setReturnTarget] = useState<Shipment | null>(null)
  const [returnPickerOpen, setReturnPickerOpen] = useState(false)
  const [invoiceTarget, setInvoiceTarget] = useState<Shipment | null>(null)

  const shipmentsQuery = useO2cList<Shipment>(unit, "/shipments", deliveryPage)
  const returnsQuery = useO2cList<SalesReturn>(
    unit,
    "/sales-returns",
    returnPage
  )
  const lookups = useO2cLookups(unit)

  const canSales = canOperateSales(role)
  const canFinance = canOperateArFinance(role)

  function shipmentStatus(shipment: Shipment) {
    if (lookups.returnByShipmentId.has(shipment.id)) return "RETURNED"
    if (lookups.invoiceByShipmentId.has(shipment.id)) return "INVOICED"
    return "PENDING_INVOICE"
  }

  function shipmentLabel(shipment: Shipment) {
    const order = lookups.orderById.get(shipment.sales_order_id)
    if (!order) return `SO #${shipment.sales_order_id}`
    return `${order.number} · ${lookups.customerName(order.customer_id)}`
  }

  const filteredShipments = useMemo(() => {
    const term = search.trim().toLowerCase()
    return paginatedItems(shipmentsQuery.data).filter((shipment) => {
      const status = shipmentStatus(shipment)
      if (statusFilter !== "all" && status !== statusFilter) return false
      if (!term) return true
      const order = lookups.orderById.get(shipment.sales_order_id)
      const customer = order
        ? lookups.customerName(order.customer_id).toLowerCase()
        : ""
      return (
        (shipment.number ?? "").toLowerCase().includes(term) ||
        (order?.number ?? "").toLowerCase().includes(term) ||
        customer.includes(term)
      )
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipmentsQuery.data, search, statusFilter, lookups])

  const filteredReturns = useMemo(() => {
    const term = search.trim().toLowerCase()
    return paginatedItems(returnsQuery.data).filter((ret) => {
      if (!term) return true
      const shipment = lookups.shipmentById.get(ret.shipment_id)
      const order = lookups.orderForShipment(ret.shipment_id)
      const customer = order
        ? lookups.customerName(order.customer_id).toLowerCase()
        : ""
      return (
        (ret.number ?? "").toLowerCase().includes(term) ||
        (ret.reason ?? "").toLowerCase().includes(term) ||
        (shipment?.number ?? "").toLowerCase().includes(term) ||
        (order?.number ?? "").toLowerCase().includes(term) ||
        customer.includes(term)
      )
    })
  }, [returnsQuery.data, search, lookups])

  const shipmentsMeta = paginatedMeta(shipmentsQuery.data)
  const returnsMeta = paginatedMeta(returnsQuery.data)

  const hasDeliveryFilters = Boolean(search.trim()) || statusFilter !== "all"
  const hasReturnFilters = Boolean(search.trim())

  const deliveryStats = useMemo(() => {
    let pending = 0
    let invoiced = 0
    let returned = 0
    for (const shipment of lookups.lists.shipments) {
      if (lookups.returnByShipmentId.has(shipment.id)) returned += 1
      else if (lookups.invoiceByShipmentId.has(shipment.id)) invoiced += 1
      else pending += 1
    }
    return { pending, invoiced, returned }
  }, [lookups])

  const deliveryColumns: ColumnDef<Shipment>[] = [
    {
      accessorKey: "number",
      header: "Delivery (DO)",
      cell: ({ row }) => (
        <span className="font-semibold">{row.original.number}</span>
      ),
    },
    {
      id: "order",
      header: "Sales Order",
      cell: ({ row }) => {
        const order = lookups.orderById.get(row.original.sales_order_id)
        return (
          <span className="font-medium">
            {order?.number ?? `SO #${row.original.sales_order_id}`}
          </span>
        )
      },
    },
    {
      id: "customer",
      header: "Customer",
      cell: ({ row }) => {
        const order = lookups.orderById.get(row.original.sales_order_id)
        return order ? lookups.customerName(order.customer_id) : "-"
      },
    },
    {
      accessorKey: "date",
      header: "Delivery date",
      cell: ({ row }) => tanggal(row.original.date),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={shipmentStatus(row.original)} />,
    },
    {
      id: "actions",
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const status = shipmentStatus(row.original)
        const pending = status === "PENDING_INVOICE"
        return (
          <div className="flex flex-wrap justify-end gap-2">
            {pending && canFinance && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setInvoiceTarget(row.original)}
              >
                <Invoice aria-hidden data-icon="inline-start" />
                Invoice
              </Button>
            )}
            {pending && canSales && (
              <Button
                size="sm"
                variant="destructive-outline"
                onClick={() => setReturnTarget(row.original)}
              >
                <Undo aria-hidden data-icon="inline-start" />
                Return
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpenSalesOrder(row.original.sales_order_id)}
            >
              SO <ArrowUpRight aria-hidden data-icon="inline-end" />
            </Button>
          </div>
        )
      },
    },
  ]

  const returnColumns: ColumnDef<SalesReturn>[] = [
    {
      accessorKey: "number",
      header: "Return (RT)",
      cell: ({ row }) => (
        <span className="font-semibold">{row.original.number}</span>
      ),
    },
    {
      id: "shipment",
      header: "Delivery / SO",
      cell: ({ row }) => {
        const shipment = lookups.shipmentById.get(row.original.shipment_id)
        const order = lookups.orderForShipment(row.original.shipment_id)
        return (
          <div className="flex flex-col">
            <span className="font-medium">
              {shipment?.number ?? `DO #${row.original.shipment_id}`}
            </span>
            {order && (
              <span className="text-xs text-muted-foreground">
                {order.number} · {lookups.customerName(order.customer_id)}
              </span>
            )}
          </div>
        )
      },
    },
    {
      accessorKey: "date",
      header: "Return date",
      cell: ({ row }) => tanggal(row.original.date),
    },
    {
      accessorKey: "reason",
      header: "Reason",
      cell: ({ row }) => (
        <span className="line-clamp-2 max-w-md text-sm">
          {row.original.reason}
        </span>
      ),
    },
    {
      id: "actions",
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const order = lookups.orderForShipment(row.original.shipment_id)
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

  return (
    <>
      <ErrorMessage error={shipmentsQuery.error ?? returnsQuery.error} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Pending invoice
          </span>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {deliveryStats.pending.toLocaleString("en-US")}
          </span>
          <span className="text-xs text-muted-foreground">
            Ready to invoice or return before billing
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Invoiced deliveries
          </span>
          <span className="text-2xl font-semibold tracking-tight text-primary tabular-nums">
            {deliveryStats.invoiced.toLocaleString("en-US")}
          </span>
          <span className="text-xs text-muted-foreground">
            Billed as AR invoices
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Returned before invoice
          </span>
          <span className="text-2xl font-semibold tracking-tight text-destructive-ink tabular-nums">
            {deliveryStats.returned.toLocaleString("en-US")}
          </span>
          <span className="text-xs text-muted-foreground">
            Full returns closed prior to invoicing
          </span>
        </div>
      </div>
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value === "returns" ? "returns" : "deliveries")
          setSearch("")
          setStatusFilter("all")
        }}
        className="gap-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList aria-label="Deliveries and returns">
            <TabsTrigger value="deliveries">
              Deliveries (DO)
              {shipmentsQuery.data ? ` (${shipmentsMeta.total})` : ""}
            </TabsTrigger>
            <TabsTrigger value="returns">
              Returns before invoice (RT)
              {returnsQuery.data ? ` (${returnsMeta.total})` : ""}
            </TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap gap-2">
            {canSales && (
              <>
                <Button
                  variant="outline"
                  onClick={() => setReturnPickerOpen(true)}
                  disabled={lookups.pendingShipments.length === 0}
                >
                  <Undo aria-hidden data-icon="inline-start" />
                  Record return
                </Button>
                <Button
                  onClick={() => setDeliveryOpen(true)}
                  disabled={lookups.unshippedOrders.length === 0}
                >
                  <Plus aria-hidden data-icon="inline-start" />
                  Record delivery
                </Button>
              </>
            )}
          </div>
        </div>

        <TabsContent value="deliveries">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-1">
                <CardTitle>Deliveries (DO)</CardTitle>
                <CardDescription>
                  {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
                  Uninvoiced deliveries can either be invoiced or returned in
                  full.
                </CardDescription>
              </div>
              <CardAction>
                <div className="flex flex-wrap items-center gap-2">
                  <InputGroup className="w-56">
                    <InputGroupInput
                      type="search"
                      aria-label="Search DO, SO, or customer"
                      placeholder="Search DO, SO, or buyer…"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                    <InputGroupAddon align="inline-end">
                      <Search
                        aria-hidden
                        className="size-4 text-muted-foreground"
                      />
                    </InputGroupAddon>
                  </InputGroup>
                  <OptionSelect
                    label="Filter by delivery status"
                    className="w-40"
                    value={statusFilter}
                    options={[
                      { value: "all", label: "All statuses" },
                      { value: "PENDING_INVOICE", label: "Pending invoice" },
                      { value: "INVOICED", label: "Invoiced" },
                      { value: "RETURNED", label: "Returned" },
                    ]}
                    onChange={(value) => setStatusFilter(value || "all")}
                  />
                  {hasDeliveryFilters && (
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
                          disabled={shipmentsQuery.isFetching}
                          onClick={() => void shipmentsQuery.refetch()}
                          aria-label="Refresh deliveries"
                        />
                      }
                    >
                      <Refresh
                        aria-hidden
                        className={cn(
                          shipmentsQuery.isFetching && "animate-spin"
                        )}
                      />
                    </TooltipTrigger>
                    <TooltipContent>Refresh deliveries</TooltipContent>
                  </Tooltip>
                </div>
              </CardAction>
            </CardHeader>
            <CardContent flush>
              <DataTable
                rows={filteredShipments}
                columns={deliveryColumns}
                loading={shipmentsQuery.isPending}
                onRowClick={(row) => onOpenSalesOrder(row.sales_order_id)}
              />
              {!shipmentsQuery.isPending && filteredShipments.length === 0 && (
                <EmptyState
                  icon={Truck}
                  title={
                    hasDeliveryFilters
                      ? "No matching deliveries"
                      : "No deliveries yet"
                  }
                  description={
                    hasDeliveryFilters
                      ? "Try clearing your search or status filter."
                      : "Record a Delivery Order from any open Sales Order."
                  }
                  action={
                    hasDeliveryFilters ? (
                      <Button
                        variant="outline"
                        onClick={() => {
                          setSearch("")
                          setStatusFilter("all")
                        }}
                      >
                        Reset filters
                      </Button>
                    ) : canSales && lookups.unshippedOrders.length > 0 ? (
                      <Button onClick={() => setDeliveryOpen(true)}>
                        <Plus aria-hidden data-icon="inline-start" />
                        Record delivery
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </CardContent>
            {shipmentsQuery.data && shipmentsMeta.last_page > 1 && (
              <CardFooter className="justify-end">
                <Pagination
                  page={deliveryPage}
                  lastPage={shipmentsMeta.last_page}
                  change={setDeliveryPage}
                />
              </CardFooter>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="returns">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-1">
                <CardTitle>Sales returns (before invoice)</CardTitle>
                <CardDescription>
                  Full delivery returns recorded prior to AR invoicing.
                </CardDescription>
              </div>
              <CardAction>
                <div className="flex flex-wrap items-center gap-2">
                  <InputGroup className="w-56">
                    <InputGroupInput
                      type="search"
                      aria-label="Search return number, DO, or reason"
                      placeholder="Search RT, DO, or reason…"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                    <InputGroupAddon align="inline-end">
                      <Search
                        aria-hidden
                        className="size-4 text-muted-foreground"
                      />
                    </InputGroupAddon>
                  </InputGroup>
                  {hasReturnFilters && (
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
                          disabled={returnsQuery.isFetching}
                          onClick={() => void returnsQuery.refetch()}
                          aria-label="Refresh returns"
                        />
                      }
                    >
                      <Refresh
                        aria-hidden
                        className={cn(
                          returnsQuery.isFetching && "animate-spin"
                        )}
                      />
                    </TooltipTrigger>
                    <TooltipContent>Refresh returns</TooltipContent>
                  </Tooltip>
                </div>
              </CardAction>
            </CardHeader>
            <CardContent flush>
              <DataTable
                rows={filteredReturns}
                columns={returnColumns}
                loading={returnsQuery.isPending}
                onRowClick={(row) => {
                  const order = lookups.orderForShipment(row.shipment_id)
                  if (order) onOpenSalesOrder(order.id)
                }}
              />
              {!returnsQuery.isPending && filteredReturns.length === 0 && (
                <EmptyState
                  icon={Undo}
                  title={
                    hasReturnFilters
                      ? "No matching returns"
                      : "No sales returns recorded"
                  }
                  description={
                    hasReturnFilters
                      ? "Try clearing your search query."
                      : "Deliveries rejected before invoicing can be returned here."
                  }
                  action={
                    hasReturnFilters ? (
                      <Button variant="outline" onClick={() => setSearch("")}>
                        Reset filters
                      </Button>
                    ) : canSales && lookups.pendingShipments.length > 0 ? (
                      <Button
                        variant="outline"
                        onClick={() => setReturnPickerOpen(true)}
                      >
                        <Undo aria-hidden data-icon="inline-start" />
                        Record return
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </CardContent>
            {returnsQuery.data && returnsMeta.last_page > 1 && (
              <CardFooter className="justify-end">
                <Pagination
                  page={returnPage}
                  lastPage={returnsMeta.last_page}
                  change={setReturnPage}
                />
              </CardFooter>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <CreateDeliveryDialog
        unit={unit}
        open={deliveryOpen}
        onOpenChange={setDeliveryOpen}
        unshippedOrders={lookups.unshippedOrders}
        customerName={lookups.customerName}
      />
      <CreateReturnDialog
        unit={unit}
        open={Boolean(returnTarget) || returnPickerOpen}
        onOpenChange={(open) => {
          if (!open) {
            setReturnTarget(null)
            setReturnPickerOpen(false)
          }
        }}
        presetShipment={returnTarget}
        pendingShipments={lookups.pendingShipments}
        shipmentLabel={shipmentLabel}
      />
      <CreateSalesInvoiceDialog
        unit={unit}
        open={Boolean(invoiceTarget)}
        onOpenChange={(open) => {
          if (!open) setInvoiceTarget(null)
        }}
        presetShipment={invoiceTarget}
        shipmentLabel={shipmentLabel}
      />
    </>
  )
}
