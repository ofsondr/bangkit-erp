import { lazy, Suspense, useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import {
  ArrowLeft,
  ArrowUpRight,
  FileVerified,
  Paperclip,
  Plus,
  Refresh,
  Search,
  ShoppingBag,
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
import { StatusBadge } from "@/components/layout/StatusBadge"
import { WorkspaceLoading } from "@/components/layout/WorkspaceLoading"
import { useMasterData } from "@/features/master-data/queries"
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { rupiah, tanggal } from "@/utils/format"
const CustomerPurchaseOrderDetail = lazy(() =>
  import("./CustomerPurchaseOrderDetail").then((module) => ({
    default: module.CustomerPurchaseOrderDetail,
  }))
)
const CustomerPurchaseOrderForm = lazy(() =>
  import("./CustomerPurchaseOrderForm").then((module) => ({
    default: module.CustomerPurchaseOrderForm,
  }))
)
import {
  canOperateSales,
  centsToDecimal,
  type CustomerPurchaseOrder,
  paginatedItems,
  paginatedMeta,
  toCents,
  useCustomerPurchaseOrderAction,
  useCustomerPurchaseOrderDetail,
  useCustomerPurchaseOrders,
  useO2cLookups,
} from "./queries"

export function CustomerPurchaseOrdersPage({
  unit,
  unitInfo,
  role,
  initialSelected = null,
  onOpenSalesOrder,
}: {
  unit: number
  unitInfo?: BusinessUnit
  role: Role
  initialSelected?: number | null
  onOpenSalesOrder?: (salesOrderId: number) => void
}) {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number | null>(initialSelected)
  const [creating, setCreating] = useState(false)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [convertingId, setConvertingId] = useState<number | null>(null)

  const query = useCustomerPurchaseOrders(unit, page)
  const lookups = useO2cLookups(unit)
  const detail = useCustomerPurchaseOrderDetail(
    unit,
    selected,
    selected !== null
  )
  const master = useMasterData(unit, creating, "sales")
  const convertAction = useCustomerPurchaseOrderAction(unit)
  const canCreate = canOperateSales(role)

  const summary = useMemo(() => {
    let received = 0
    let validated = 0
    let converted = 0
    let activeValue = 0n
    for (const po of lookups.lists.customerPos) {
      if (po.status === "DITERIMA") received += 1
      else if (po.status === "VALIDASI") validated += 1
      else if (po.status === "TERKONVERSI") converted += 1
      if (po.status !== "DITOLAK") activeValue += toCents(po.total_amount)
    }
    return { received, validated, converted, activeValue }
  }, [lookups.lists.customerPos])

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return paginatedItems(query.data).filter((po) => {
      if (statusFilter !== "all" && po.status !== statusFilter) return false
      if (!term) return true
      const linkedSo = lookups.orderByCustomerPoId.get(po.id)
      return (
        po.po_number.toLowerCase().includes(term) ||
        lookups.customerMatches(po.customer_id, term) ||
        (linkedSo?.number ?? "").toLowerCase().includes(term)
      )
    })
  }, [query.data, search, statusFilter, lookups])

  const meta = paginatedMeta(query.data)
  const hasFilters = Boolean(search.trim()) || statusFilter !== "all"

  function handleQuickConvert(po: CustomerPurchaseOrder) {
    setConvertingId(po.id)
    convertAction.mutate(
      {
        path: `/customer-purchase-orders/${po.id}/convert`,
        body: {},
        successMessage: `Sales Order dibuat dari PO ${po.po_number}`,
      },
      {
        onSuccess: (result) => {
          if (result.data?.id) {
            onOpenSalesOrder?.(result.data.id)
          }
        },
        onSettled: () => setConvertingId(null),
      }
    )
  }

  const columns: ColumnDef<CustomerPurchaseOrder>[] = [
    {
      accessorKey: "po_number",
      header: "PO Pelanggan",
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          <span className="tabular-nums font-semibold">
            {row.original.po_number}
          </span>
          {row.original.attachment?.name && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Paperclip aria-hidden className="size-3" />
              <span className="max-w-36 truncate">
                {row.original.attachment.name}
              </span>
            </span>
          )}
        </div>
      ),
    },
    {
      id: "customer",
      header: "Pelanggan",
      cell: ({ row }) => (
        <span className="block max-w-44 font-medium whitespace-normal">
          {lookups.customerName(row.original.customer_id)}
        </span>
      ),
    },
    {
      accessorKey: "date",
      header: "Tanggal PO",
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5 text-xs">
          <span className="text-sm text-foreground">
            {tanggal(row.original.date)}
          </span>
          <span className="text-muted-foreground">
            Kirim: {tanggal(row.original.requested_delivery_date)}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "sales_order",
      header: "Sales Order",
      cell: ({ row }) => {
        const linkedSo = lookups.orderByCustomerPoId.get(row.original.id)
        if (!linkedSo) {
          return <span className="text-xs text-muted-foreground">—</span>
        }
        return (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="tabular-nums h-auto p-0 text-xs font-semibold"
            onClick={() => onOpenSalesOrder?.(linkedSo.id)}
          >
            {linkedSo.number}
            <ArrowUpRight aria-hidden className="size-3.5" />
          </Button>
        )
      },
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
      cell: ({ row }) => {
        const po = row.original
        const linkedSo = lookups.orderByCustomerPoId.get(po.id)
        const canConvert =
          canCreate && (po.status === "DITERIMA" || po.status === "VALIDASI")
        return (
          <div className="flex items-center justify-end gap-1.5">
            {canConvert && (
              <Button
                size="sm"
                loading={convertingId === po.id}
                disabled={convertAction.isPending && convertingId !== po.id}
                onClick={() => handleQuickConvert(po)}
              >
                <ShoppingBag aria-hidden data-icon="inline-start" />
                Buat SO
              </Button>
            )}
            {po.status === "TERKONVERSI" && linkedSo && onOpenSalesOrder && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpenSalesOrder(linkedSo.id)}
              >
                Buka SO
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelected(po.id)}
            >
              Detail
              <ArrowUpRight aria-hidden data-icon="inline-end" />
            </Button>
          </div>
        )
      },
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
          <WorkspaceLoading
            variant="form"
            label="Memuat formulir PO Pelanggan…"
          />
        )}
        {master.data && lookups.queries.customers.data && (
          <Suspense
            fallback={
              <WorkspaceLoading
                variant="form"
                label="Memuat formulir PO Pelanggan…"
              />
            }
          >
            <CustomerPurchaseOrderForm
              unit={unit}
              master={master.data}
              customers={lookups.lists.customers}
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
    const rawPo = detail.data?.data
    const po = rawPo && !Array.isArray(rawPo) ? rawPo : undefined
    const customer = po ? lookups.customerById.get(po.customer_id) : undefined
    const linkedOrder = po
      ? lookups.orderByCustomerPoId.get(po.id)
      : undefined
    const overdueInvoices = po
      ? (lookups.overdueInvoicesByCustomerId.get(po.customer_id) ?? [])
      : []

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
          <WorkspaceLoading
            variant="detail"
            label="Memuat detail PO Pelanggan…"
          />
        )}
        {po && (
          <Suspense
            fallback={
              <WorkspaceLoading
                variant="detail"
                label="Memuat detail PO Pelanggan…"
              />
            }
          >
            <CustomerPurchaseOrderDetail
              unit={unit}
              unitInfo={unitInfo}
              role={role}
              po={po}
              customer={customer}
              customerName={lookups.customerName(po.customer_id)}
              linkedOrder={linkedOrder}
              overdueInvoices={overdueInvoices}
              onOpenSalesOrder={onOpenSalesOrder}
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
          label="Diterima (perlu validasi)"
          value={summary.received.toLocaleString("id-ID")}
          active={statusFilter === "DITERIMA"}
          onClick={() =>
            setStatusFilter((prev) =>
              prev === "DITERIMA" ? "all" : "DITERIMA"
            )
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Tervalidasi (siap naik SO)"
          value={summary.validated.toLocaleString("id-ID")}
          active={statusFilter === "VALIDASI"}
          onClick={() =>
            setStatusFilter((prev) =>
              prev === "VALIDASI" ? "all" : "VALIDASI"
            )
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Sudah jadi Sales Order"
          value={summary.converted.toLocaleString("id-ID")}
          tone="success"
          active={statusFilter === "TERKONVERSI"}
          onClick={() =>
            setStatusFilter((prev) =>
              prev === "TERKONVERSI" ? "all" : "TERKONVERSI"
            )
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Nilai PO aktif"
          value={rupiah(centsToDecimal(summary.activeValue))}
          tone="primary"
          size="compact"
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Daftar PO Pelanggan</CardTitle>
            <CardDescription>
              {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
              {query.data
                ? `${meta.total.toLocaleString("id-ID")} PO pelanggan`
                : "PO pelanggan PT aktif"}
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-64">
                <InputGroupInput
                  type="search"
                  aria-label="Cari nomor PO, pelanggan, atau nomor SO"
                  placeholder="Cari no. PO atau pelanggan…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter berdasarkan status PO pelanggan"
                className="w-44"
                value={statusFilter}
                options={[
                  { value: "all", label: "Semua status" },
                  { value: "DITERIMA", label: "Diterima" },
                  { value: "VALIDASI", label: "Tervalidasi" },
                  { value: "TERKONVERSI", label: "Jadi Sales Order" },
                  { value: "DITOLAK", label: "Ditolak" },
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
                      aria-label="Muat ulang daftar PO Pelanggan"
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(query.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Muat ulang PO Pelanggan</TooltipContent>
              </Tooltip>
              {canCreate && (
                <Button onClick={() => setCreating(true)}>
                  <Plus aria-hidden data-icon="inline-start" />
                  Catat PO Pelanggan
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
            onRowClick={(row) => setSelected(row.id)}
          />
          {!query.isPending && rows.length === 0 && (
            <EmptyState
              icon={FileVerified}
              title={
                hasFilters
                  ? "Tidak ada PO Pelanggan yang cocok"
                  : "Belum ada PO Pelanggan"
              }
              description={
                hasFilters
                  ? "Coba ubah kata kunci pencarian atau pilih status lain."
                  : "Catat PO dari pelanggan terlebih dahulu, validasi kelayakannya, lalu naikkan ke Sales Order dalam sekali klik."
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
                  <Button onClick={() => setCreating(true)}>
                    <Plus aria-hidden data-icon="inline-start" />
                    Catat PO Pelanggan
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
    </>
  )
}
