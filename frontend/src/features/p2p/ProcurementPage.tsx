import { lazy, Suspense, useState } from "react"
import { useMutation } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import {
  ArrowLeft,
  ArrowSwapHorizontal,
  ArrowUpRight,
  Download,
  FileText,
  Plus,
  Refresh,
  Search,
  X,
} from "@/components/icons"
import { toast } from "sonner"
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
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { ConfirmAction } from "@/components/layout/ConfirmAction"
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
import {
  canOperateSales,
  paginatedItems,
  type SalesOrder,
  useO2cList,
} from "@/features/o2c/queries"
import { downloadBlob, errorMessage } from "@/lib/api"
import { hasFullAccess, type Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { rupiah, tanggal, today } from "@/utils/format"
const PendingApprovalsWidget = lazy(() =>
  import("@/features/dashboard/PendingApprovalsWidget").then((module) => ({
    default: module.PendingApprovalsWidget,
  }))
)
const ConvertIntercompanyPoDialog = lazy(() =>
  import("@/features/o2c/O2cDialogs").then((module) => ({
    default: module.ConvertIntercompanyPoDialog,
  }))
)
const OrderDetail = lazy(() =>
  import("./OrderDetail").then((module) => ({ default: module.OrderDetail }))
)
const OrderForm = lazy(() =>
  import("./OrderForm").then((module) => ({ default: module.OrderForm }))
)
const RequestDetail = lazy(() =>
  import("./RequestDetail").then((module) => ({
    default: module.RequestDetail,
  }))
)
import {
  type List,
  type Order,
  type OrderSummary,
  type PurchaseRequest,
  type PurchaseRequestDetail,
  useSave,
  useUnitData,
} from "./queries"

export function ProcurementPage({
  unit,
  role,
  mode,
  initialSelected = null,
  onOpenSalesOrder,
}: {
  unit: number
  role: Role
  mode: "orders" | "requests" | "inbox"
  initialSelected?: number | null
  onOpenSalesOrder?: (salesOrderId: number) => void
}) {
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number | null>(initialSelected)
  const [creating, setCreating] = useState(false)
  const [duplicateFrom, setDuplicateFrom] = useState<Order | null>(null)
  const [reviseOrder, setReviseOrder] = useState<Order | null>(null)
  const [convertPo, setConvertPo] = useState<OrderSummary | null>(null)
  const [draftSearch, setDraftSearch] = useState("")
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")

  const inboxSalesOrders = useO2cList<SalesOrder>(
    unit,
    "/sales-orders",
    1,
    mode === "inbox"
  )
  const salesOrderByPoId = new Map<number, SalesOrder>()
  for (const so of paginatedItems(inboxSalesOrders.data)) {
    if (so.purchase_order_id !== null) {
      salesOrderByPoId.set(so.purchase_order_id, so)
    }
  }
  const canConvertPo = mode === "inbox" && canOperateSales(role)

  const listPath = {
    orders: "/purchase-orders",
    requests: "/purchase-requests",
    inbox: "/intercompany-inbox",
  }[mode]

  const queryParams =
    mode === "orders"
      ? {
          search: search || undefined,
          status: statusFilter === "all" ? undefined : statusFilter,
        }
      : mode === "requests" && statusFilter !== "all"
        ? { status: statusFilter }
        : undefined

  const query = useUnitData<List<OrderSummary | PurchaseRequest>>(
    unit,
    listPath,
    page,
    true,
    queryParams
  )
  const orderDetail = useUnitData<{ data: Order }>(
    unit,
    listPath + "/" + selected,
    1,
    selected !== null && mode !== "requests"
  )
  const requestDetail = useUnitData<{ data: PurchaseRequestDetail }>(
    unit,
    listPath + "/" + selected,
    1,
    selected !== null && mode === "requests"
  )
  const formActive = creating || Boolean(duplicateFrom) || Boolean(reviseOrder)
  const master = useMasterData(unit, formActive, "purchasing")
  const requests = useUnitData<List<PurchaseRequest>>(
    unit,
    "/purchase-requests",
    1,
    creating && mode === "orders" && !duplicateFrom && !reviseOrder,
    { status: "APPROVED", per_page: 100 }
  )
  const save = useSave(unit)
  const exportCsv = useMutation({
    mutationFn: () =>
      downloadBlob(
        "/purchase-orders/export",
        `purchase-orders-${today()}.csv`,
        queryParams,
        unit
      ),
    onSuccess: () => toast.success("Daftar Purchase Order diekspor ke CSV"),
    onError: (error) => toast.error(errorMessage(error)),
  })

  const canCreate =
    mode !== "inbox" && (role === "ADMIN_UNIT" || hasFullAccess(role))
  const canApprove = role === "APPROVER" || hasFullAccess(role)
  const hasFilters = Boolean(search) || statusFilter !== "all"

  const columns: ColumnDef<OrderSummary | PurchaseRequest>[] = [
    {
      id: "number",
      header: "Nomor Dokumen",
      cell: ({ row: { original } }) => (
        <span className="font-semibold">
          {"po_number" in original ? original.po_number : original.pr_number}
        </span>
      ),
    },
    {
      id: "partner",
      header: mode === "inbox" ? "Pembeli" : "Vendor",
      cell: ({ row: { original } }) =>
        "po_number" in original && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 whitespace-normal">
            <span>{original.vendor_name ?? original.buyer_name}</span>
            {(original.is_intercompany || mode === "inbox") && (
              <Badge variant="intercompany">Intercompany</Badge>
            )}
          </div>
        ),
    },
    {
      id: "requester",
      header: "Pemohon",
      cell: ({ row: { original } }) =>
        !("po_number" in original) && (
          <span>
            {original.requester_name ?? "-"}
            {original.items_count !== undefined
              ? ` (${original.items_count} item)`
              : ""}
          </span>
        ),
    },
    {
      id: "date",
      header: "Tanggal",
      cell: ({ row: { original } }) =>
        tanggal(
          "po_number" in original ? original.order_date : original.request_date
        ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: "total",
      header: () => <div className="text-right">Total</div>,
      cell: ({ row: { original } }) =>
        "po_number" in original && (
          <div className="text-right font-medium tabular-nums">
            {rupiah(original.total_amount)}
          </div>
        ),
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row: { original } }) => {
        if ("po_number" in original) {
          const convertedSo =
            mode === "inbox" ? salesOrderByPoId.get(original.id) : undefined
          const convertible =
            canConvertPo &&
            !convertedSo &&
            ["APPROVED", "PARTIAL_RECEIVED", "RECEIVED"].includes(
              original.status
            )

          return (
            <div className="flex flex-nowrap items-center justify-end gap-2 whitespace-nowrap">
              {convertedSo && onOpenSalesOrder && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenSalesOrder(convertedSo.id)}
                >
                  {convertedSo.number}
                  <ArrowUpRight aria-hidden data-icon="inline-end" />
                </Button>
              )}
              {convertible && (
                <Button
                  size="sm"
                  onClick={() => setConvertPo(original)}
                >
                  <ArrowSwapHorizontal aria-hidden data-icon="inline-start" />
                  Konversi ke SO
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelected(original.id)}
              >
                Buka <ArrowUpRight aria-hidden data-icon="inline-end" />
              </Button>
            </div>
          )
        }

        const actions =
          original.status === "DRAFT" && canCreate
            ? [["submit", "Ajukan"]]
            : original.status === "SUBMITTED" && canApprove
              ? [
                  ["approve", "Setujui"],
                  ["reject", "Tolak"],
                ]
              : []

        return (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelected(original.id)}
            >
              Buka <ArrowUpRight aria-hidden data-icon="inline-end" />
            </Button>
            {actions.map(([action, label]) => {
              const transition = {
                path: `/purchase-requests/${original.id}/transition`,
                body: { action },
              }
              if (action === "reject") {
                return (
                  <ConfirmAction
                    key={action}
                    label={label}
                    title="Tolak Purchase Request?"
                    description={`${original.pr_number} akan ditandai sebagai ditolak.`}
                    disabled={save.isPending}
                    onConfirm={() => save.mutateAsync(transition)}
                  />
                )
              }
              return (
                <Button
                  key={action}
                  variant="outline"
                  size="sm"
                  disabled={save.isPending}
                  onClick={() => save.mutate(transition)}
                >
                  {label}
                </Button>
              )
            })}
          </div>
        )
      },
    },
  ]

  function closeForm() {
    setCreating(false)
    setDuplicateFrom(null)
    setReviseOrder(null)
  }

  if (formActive)
    return (
      <>
        <Button className="self-start" variant="outline" onClick={closeForm}>
          <ArrowLeft aria-hidden data-icon="inline-start" />
          {reviseOrder ? "Kembali ke detail PO" : "Kembali ke daftar"}
        </Button>
        <ErrorMessage error={master.error ?? requests.error} />
        {master.isPending && (
          <WorkspaceLoading variant="form" label="Memuat opsi pengadaan…" />
        )}
        {master.data && (
          <Suspense
            fallback={
              <WorkspaceLoading
                variant="form"
                label="Memuat formulir pengadaan…"
              />
            }
          >
            <OrderForm
              unit={unit}
              master={master.data}
              requests={requests.data?.data ?? []}
              request={mode === "requests"}
              duplicateFrom={duplicateFrom}
              reviseOrder={reviseOrder}
              onSaved={(id) => {
                closeForm()
                setSelected(id)
              }}
            />
          </Suspense>
        )}
      </>
    )

  if (selected !== null) {
    const activeError =
      mode === "requests" ? requestDetail.error : orderDetail.error
    const activePending =
      mode === "requests" ? requestDetail.isPending : orderDetail.isPending

    return (
      <>
        <Button
          data-screen-only
          className="self-start"
          variant="outline"
          onClick={() => setSelected(null)}
        >
          <ArrowLeft aria-hidden data-icon="inline-start" /> Kembali ke daftar
        </Button>
        <ErrorMessage error={activeError} />
        {activePending && (
          <WorkspaceLoading variant="detail" label="Memuat dokumen…" />
        )}
        {mode === "requests" && requestDetail.data && (
          <Suspense
            fallback={
              <WorkspaceLoading variant="detail" label="Memuat dokumen…" />
            }
          >
            <RequestDetail
              unit={unit}
              request={requestDetail.data.data}
              role={role}
            />
          </Suspense>
        )}
        {mode !== "requests" && orderDetail.data && (
          <Suspense
            fallback={
              <WorkspaceLoading variant="detail" label="Memuat dokumen…" />
            }
          >
            <OrderDetail
            unit={unit}
            order={orderDetail.data.data}
            role={role}
            inbox={mode === "inbox"}
            convertedSalesOrder={
              mode === "inbox"
                ? salesOrderByPoId.get(orderDetail.data.data.id)
                : undefined
            }
            onOpenSalesOrder={onOpenSalesOrder}
            onDuplicate={
              mode === "orders"
                ? (source) => {
                    setSelected(null)
                    setDuplicateFrom(source)
                  }
                : undefined
            }
            onRevise={
              mode === "orders"
                ? (source) => {
                    setReviseOrder(source)
                  }
                : undefined
            }
          />
          </Suspense>
        )}
      </>
    )
  }

  const listLabel =
    mode === "orders"
      ? "Daftar Purchase Order"
      : mode === "requests"
        ? "Daftar Purchase Request"
        : "PO intercompany masuk"

  const statusOptions =
    mode === "orders"
      ? [
          { value: "all", label: "Semua status" },
          { value: "DRAFT", label: "Draf" },
          { value: "PENDING_APPROVAL", label: "Menunggu Persetujuan" },
          { value: "APPROVED", label: "Disetujui" },
          { value: "PARTIAL_RECEIVED", label: "Diterima Sebagian" },
          { value: "RECEIVED", label: "Diterima Lengkap" },
          { value: "REJECTED", label: "Ditolak" },
          { value: "CANCELLED", label: "Dibatalkan" },
        ]
      : [
          { value: "all", label: "Semua status" },
          { value: "DRAFT", label: "Draf" },
          { value: "SUBMITTED", label: "Menunggu Persetujuan" },
          { value: "APPROVED", label: "Disetujui" },
          { value: "CONVERTED", label: "Dikonversi ke PO" },
          { value: "REJECTED", label: "Ditolak" },
        ]

  return (
    <>
      {mode === "orders" && role === "APPROVER" && (
        <Suspense fallback={null}>
          <PendingApprovalsWidget
            onOpenOrder={(_, orderId) => setSelected(orderId)}
          />
        </Suspense>
      )}
      <ErrorMessage error={query.error ?? save.error ?? exportCsv.error} />
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>{listLabel}</CardTitle>
            <CardDescription>
              {query.data
                ? `${query.data.meta.total.toLocaleString("id-ID")} dokumen`
                : "Dokumen PT aktif"}
            </CardDescription>
          </div>
          <CardAction>
            {mode !== "inbox" && (
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  setSearch(draftSearch.trim())
                  setPage(1)
                }}
              >
                {mode === "orders" && (
                  <InputGroup className="w-56">
                    <InputGroupInput
                      type="search"
                      aria-label="Cari nomor PO, vendor, atau referensi PO lama"
                      maxLength={100}
                      placeholder="Nomor PO atau vendor…"
                      value={draftSearch}
                      onChange={(event) => setDraftSearch(event.target.value)}
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        type="submit"
                        size="icon-xs"
                        aria-label="Cari"
                      >
                        <Search aria-hidden />
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                )}
                <OptionSelect
                  label="Filter berdasarkan status"
                  className="w-44"
                  value={statusFilter}
                  options={statusOptions}
                  onChange={(value) => {
                    setStatusFilter(value || "all")
                    setPage(1)
                  }}
                />
                {hasFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDraftSearch("")
                      setSearch("")
                      setStatusFilter("all")
                      setPage(1)
                    }}
                  >
                    <X aria-hidden data-icon="inline-start" />
                    Hapus
                  </Button>
                )}
              </form>
            )}
            {mode === "orders" && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      loading={exportCsv.isPending}
                      onClick={() => exportCsv.mutate()}
                    />
                  }
                >
                  <Download aria-hidden data-icon="inline-start" />
                  Ekspor CSV
                </TooltipTrigger>
                <TooltipContent>
                  Ekspor daftar PO tersaring untuk PT ini ke CSV
                </TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="icon"
                    variant="outline"
                    disabled={query.isFetching}
                    onClick={() => void query.refetch()}
                    aria-label="Muat ulang daftar"
                  />
                }
              >
                <Refresh
                  aria-hidden
                  className={cn(query.isFetching && "animate-spin")}
                />
              </TooltipTrigger>
              <TooltipContent>Muat ulang daftar</TooltipContent>
            </Tooltip>
            {canCreate && (
              <Button onClick={() => setCreating(true)}>
                <Plus aria-hidden data-icon="inline-start" />
                {mode === "requests" ? "Buat PR" : "Buat PO"}
              </Button>
            )}
          </CardAction>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={query.data?.data}
            loading={query.isPending}
            onRowClick={(row) => setSelected(row.id)}
            columns={
              mode === "requests"
                ? columns.filter(({ id }) => id !== "partner" && id !== "total")
                : columns.filter(({ id }) => id !== "requester")
            }
          />
          {query.data?.data.length === 0 && (
            <EmptyState
              icon={FileText}
              title={
                hasFilters
                  ? "Tidak ada dokumen yang cocok"
                  : "Belum ada dokumen"
              }
              description={
                hasFilters
                  ? "Coba hapus pencarian atau pilih status lain."
                  : mode === "inbox"
                    ? "PO intercompany yang disetujui dari PT Bangkit Mitra Unggas akan muncul di sini."
                    : "Dokumen untuk PT aktif akan muncul di sini."
              }
              action={
                hasFilters ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setDraftSearch("")
                      setSearch("")
                      setStatusFilter("all")
                      setPage(1)
                    }}
                  >
                    Reset filter
                  </Button>
                ) : canCreate ? (
                  <Button onClick={() => setCreating(true)}>
                    <Plus aria-hidden data-icon="inline-start" />
                    {mode === "requests" ? "Buat PR" : "Buat Purchase Order"}
                  </Button>
                ) : undefined
              }
            />
          )}
        </CardContent>
        {query.data && query.data.meta.last_page > 1 && (
          <CardFooter className="justify-end">
            <Pagination
              page={page}
              lastPage={query.data.meta.last_page}
              change={setPage}
            />
          </CardFooter>
        )}
      </Card>
      {mode === "inbox" && Boolean(convertPo) && (
        <Suspense fallback={null}>
          <ConvertIntercompanyPoDialog
            unit={unit}
            open={Boolean(convertPo)}
            onOpenChange={(open) => {
              if (!open) setConvertPo(null)
            }}
            presetOrder={convertPo}
            onConverted={(salesOrderId) => onOpenSalesOrder?.(salesOrderId)}
          />
        </Suspense>
      )}
    </>
  )
}
