import { useMemo, useState } from "react"
import documentLogo from "@/assets/bangkit-brand.svg"
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle,
  Paperclip,
  ShieldCheck,
  ShoppingBag,
  XCircle,
} from "@/components/icons"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { ErrorMessage } from "@/components/layout/feedback"
import { StatusBadge } from "@/components/layout/StatusBadge"
import { VatBadge } from "@/components/layout/VatBadge"
import {
  formatQty,
  parseNumeric,
  useInventoryBalances,
} from "@/features/inventory/queries"
import { useMasterData } from "@/features/master-data/queries"
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { rupiah, tanggal, tanggalWaktu, unitLabel } from "@/utils/format"
import { POULTRY_EXEMPT_SKU_NOTE } from "@/utils/vat"
import { formatFileSize } from "./CustomerPurchaseOrderForm"
import {
  canOperateSales,
  centsToDecimal,
  type Customer,
  type CustomerPurchaseOrder,
  type CustomerPurchaseOrderStatus,
  invoiceRemainingCents,
  paginatedItems,
  type SalesInvoice,
  type SalesOrder,
  toCents,
  useCustomerPurchaseOrderAction,
} from "./queries"

const lifecycleSteps = [
  { key: "DITERIMA", label: "PO Diterima" },
  { key: "VALIDASI", label: "Validasi Harga, Stok & Tagihan" },
  { key: "TERKONVERSI", label: "Naik ke Sales Order" },
] as const

function CustomerPoLifecycleBar({
  status,
}: {
  status: CustomerPurchaseOrderStatus
}) {
  if (status === "DITOLAK") return null
  const mappedIndex =
    status === "DITERIMA" ? 0 : status === "VALIDASI" ? 1 : 2

  return (
    <ol
      aria-label="Tahapan PO Pelanggan"
      className="grid grid-cols-1 gap-2.5 border-b border-border/80 bg-muted/20 px-(--card-padding) py-3.5 sm:grid-cols-3"
    >
      {lifecycleSteps.map((step, index) => {
        const done = index < mappedIndex || status === "TERKONVERSI"
        const current = index === mappedIndex && status !== "TERKONVERSI"
        return (
          <li key={step.key} className="flex items-center gap-2 text-xs">
            <span
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-full border text-[11px] font-semibold transition-colors",
                done
                  ? "border-primary bg-primary text-primary-foreground"
                  : current
                    ? "border-primary bg-secondary text-secondary-foreground"
                    : "border-border bg-background text-muted-foreground"
              )}
            >
              {done ? <Check aria-hidden className="size-3" /> : index + 1}
            </span>
            <span
              className={cn(
                "truncate",
                done || current
                  ? "font-medium text-foreground"
                  : "text-muted-foreground"
              )}
            >
              {step.label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function CheckRow({
  ok,
  loading = false,
  title,
  detail,
}: {
  ok: boolean
  loading?: boolean
  title: string
  detail: string
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border p-3.5 text-sm",
        loading
          ? "border-border/80 bg-muted/20"
          : ok
            ? "border-success-border bg-success-surface/55"
            : "border-destructive-border bg-destructive-surface/65"
      )}
    >
      <span
        className={cn(
          "mt-0.5 shrink-0",
          loading
            ? "text-muted-foreground"
            : ok
              ? "text-success-foreground"
              : "text-destructive-ink"
        )}
      >
        {ok ? (
          <CheckCircle aria-hidden className="size-4" />
        ) : (
          <AlertTriangle aria-hidden className="size-4" />
        )}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-semibold text-foreground">{title}</span>
        <span className="text-xs leading-relaxed text-muted-foreground">
          {detail}
        </span>
      </div>
    </div>
  )
}

export function CustomerPurchaseOrderDetail({
  unit,
  unitInfo,
  role,
  po,
  customer,
  customerName,
  linkedOrder,
  overdueInvoices,
  onOpenSalesOrder,
}: {
  unit: number
  unitInfo?: BusinessUnit
  role: Role
  po: CustomerPurchaseOrder
  customer?: Customer
  customerName: string
  linkedOrder?: SalesOrder
  overdueInvoices: SalesInvoice[]
  onOpenSalesOrder?: (salesOrderId: number) => void
}) {
  const master = useMasterData(unit, true)
  const balances = useInventoryBalances(unit, 1, true)
  const action = useCustomerPurchaseOrderAction(unit)

  const [pendingAction, setPendingAction] = useState<
    "validate" | "reject" | "convert" | null
  >(null)
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState("")

  const canOperate = canOperateSales(role)
  const isActionable = po.status === "DITERIMA" || po.status === "VALIDASI"

  const itemById = useMemo(
    () => new Map((master.data?.items ?? []).map((item) => [item.id, item])),
    [master.data?.items]
  )

  const stockByKey = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of paginatedItems(balances.data)) {
      const key = `${row.item_id}/${row.uom.toLowerCase()}`
      map.set(key, (map.get(key) ?? 0) + parseNumeric(row.balance))
    }
    return map
  }, [balances.data])

  const poLines = useMemo(
    () => (Array.isArray(po.items) ? po.items : []),
    [po.items]
  )
  const taxCents = toCents(po.tax_amount)
  const totalCents = toCents(po.total_amount)
  const subtotalCents = totalCents - taxCents
  const hasLineVat = poLines.some((line) => Boolean(line.tax_code))
  const totalDppCents = poLines.reduce(
    (sum, line) => sum + toCents(line.dpp),
    0n
  )
  const hasExemptLine = poLines.some((line) => line.tax_code === "EXEMPT")

  const validationPreview = useMemo(() => {
    const invalidPriceLines = poLines.filter((line) => {
      const missingFromActiveMaster =
        Boolean(master.data) && !itemById.has(line.item_id)
      return missingFromActiveMaster || parseNumeric(line.unit_price) <= 0
    })

    const requestedByKey = new Map<
      string,
      { item_id: number; uom: string; qty: number }
    >()
    for (const line of poLines) {
      const key = `${line.item_id}/${line.uom.toLowerCase()}`
      const existing = requestedByKey.get(key)
      const qty = parseNumeric(line.qty)
      if (existing) existing.qty += qty
      else requestedByKey.set(key, { item_id: line.item_id, uom: line.uom, qty })
    }

    const stockShortages: Array<{
      label: string
      requested: number
      available: number
      uom: string
    }> = []
    for (const [key, req] of requestedByKey) {
      const available = stockByKey.get(key) ?? 0
      if (req.qty > available) {
        const item = itemById.get(req.item_id)
        stockShortages.push({
          label: item ? `${item.sku} - ${item.name}` : `Item #${req.item_id}`,
          requested: req.qty,
          available,
          uom: req.uom,
        })
      }
    }

    const overdueTotalCents = overdueInvoices.reduce(
      (sum, inv) => sum + invoiceRemainingCents(inv),
      0n
    )

    return {
      priceOk: invalidPriceLines.length === 0,
      invalidPriceCount: invalidPriceLines.length,
      stockOk: stockShortages.length === 0,
      stockShortages,
      overdueOk: overdueInvoices.length === 0,
      overdueCount: overdueInvoices.length,
      overdueTotalCents,
    }
  }, [poLines, master.data, itemById, stockByKey, overdueInvoices])

  function runValidate() {
    setPendingAction("validate")
    action.mutate(
      {
        path: `/customer-purchase-orders/${po.id}/validate`,
        body: {},
        successMessage: `PO Pelanggan ${po.po_number} lolos validasi`,
      },
      {
        onSettled: () => setPendingAction(null),
      }
    )
  }

  function runConvert() {
    setPendingAction("convert")
    action.mutate(
      {
        path: `/customer-purchase-orders/${po.id}/convert`,
        body: {},
        successMessage: `Sales Order berhasil dibuat dari PO ${po.po_number}`,
      },
      {
        onSuccess: (result) => {
          if (result.data?.id) {
            onOpenSalesOrder?.(result.data.id)
          }
        },
        onSettled: () => setPendingAction(null),
      }
    )
  }

  function runReject() {
    const trimmed = rejectReason.trim()
    if (!trimmed) return
    setPendingAction("reject")
    action.mutate(
      {
        path: `/customer-purchase-orders/${po.id}/reject`,
        body: { reason: trimmed },
        successMessage: `PO Pelanggan ${po.po_number} ditolak`,
      },
      {
        onSuccess: () => {
          setRejectOpen(false)
          setRejectReason("")
        },
        onSettled: () => setPendingAction(null),
      }
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {po.status === "DITOLAK" && (
        <Alert variant="destructive">
          <XCircle aria-hidden />
          <AlertTitle>PO Pelanggan Ditolak</AlertTitle>
          <AlertDescription>
            Dokumen PO {po.po_number} telah ditolak dan tidak dapat divalidasi
            atau dikonversi menjadi Sales Order.
          </AlertDescription>
        </Alert>
      )}

      {po.status === "TERKONVERSI" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success-border bg-success-surface px-(--card-padding) py-4 text-sm">
          <div className="flex items-start gap-2.5">
            <CheckCircle
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-success-foreground"
            />
            <div className="flex flex-col gap-0.5">
              <p className="font-semibold text-success-foreground">
                Sudah dikonversi menjadi Sales Order
                {linkedOrder ? ` (${linkedOrder.number})` : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                {linkedOrder
                  ? `Diterbitkan pada ${tanggal(linkedOrder.date)} senilai ${rupiah(linkedOrder.total_amount)}. Konversi bersifat idempotent sehingga tidak akan membuat SO ganda.`
                  : "PO Pelanggan ini sudah memiliki Sales Order aktif pada unit terkait."}
              </p>
            </div>
          </div>
          {linkedOrder && onOpenSalesOrder && (
            <Button
              size="sm"
              onClick={() => onOpenSalesOrder(linkedOrder.id)}
            >
              <ShoppingBag aria-hidden data-icon="inline-start" />
              Buka Sales Order
              <ArrowUpRight aria-hidden data-icon="inline-end" />
            </Button>
          )}
        </div>
      )}

      <ErrorMessage error={action.error} />

      <Card className="print:overflow-visible">
        <CardHeader>
          <div className="flex items-start gap-3.5">
            <img
              className="size-12 shrink-0 rounded-lg border border-border bg-white object-contain p-2 print:size-14 print:border-0 print:p-0"
              src={documentLogo}
              alt={unitInfo?.name ?? "Bangkit ERP"}
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                PO Pelanggan
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="font-mono text-lg">
                  {po.po_number}
                </CardTitle>
                {unitInfo && <Badge variant="secondary">{unitInfo.code}</Badge>}
                <StatusBadge status={po.status} />
              </div>
              <CardDescription className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-foreground">
                  {customerName}
                </span>
                <span>·</span>
                <span>Tanggal PO {tanggal(po.date)}</span>
                <span>·</span>
                <span>Kirim diminta {tanggal(po.requested_delivery_date)}</span>
              </CardDescription>
            </div>
          </div>
          <CardAction data-screen-only>
            {canOperate && po.status === "DITERIMA" && (
              <Button
                variant="outline"
                size="sm"
                loading={action.isPending && pendingAction === "validate"}
                disabled={action.isPending}
                onClick={runValidate}
              >
                <ShieldCheck aria-hidden data-icon="inline-start" />
                Validasi PO
              </Button>
            )}
            {canOperate && isActionable && (
              <Button
                variant="destructive-outline"
                size="sm"
                disabled={action.isPending}
                onClick={() => setRejectOpen(true)}
              >
                <XCircle aria-hidden data-icon="inline-start" />
                Tolak PO
              </Button>
            )}
            {canOperate && isActionable && (
              <Button
                size="sm"
                loading={action.isPending && pendingAction === "convert"}
                disabled={action.isPending}
                onClick={runConvert}
              >
                <ShoppingBag aria-hidden data-icon="inline-start" />
                Buat SO dari PO
              </Button>
            )}
            {po.status === "TERKONVERSI" && linkedOrder && onOpenSalesOrder && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onOpenSalesOrder(linkedOrder.id)}
              >
                Buka {linkedOrder.number}
                <ArrowUpRight aria-hidden data-icon="inline-end" />
              </Button>
            )}
          </CardAction>
        </CardHeader>

        <CustomerPoLifecycleBar status={po.status} />

        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1 rounded-xl border border-border/80 bg-muted/20 p-4 text-sm">
            <p className="text-xs font-medium text-muted-foreground">
              Pelanggan
            </p>
            <p className="font-semibold">{customerName}</p>
            <p className="text-xs text-muted-foreground">
              {customer?.code ? `Kode ${customer.code}` : "Pelanggan eksternal"}
              {customer?.npwp ? ` · NPWP ${customer.npwp}` : ""}
            </p>
          </div>

          <div className="flex flex-col gap-1 rounded-xl border border-border/80 bg-muted/20 p-4 text-sm">
            <p className="text-xs font-medium text-muted-foreground">
              Jadwal dokumen
            </p>
            <dl className="grid gap-1 text-xs">
              <div>
                <dt className="inline text-muted-foreground">Tanggal PO: </dt>
                <dd className="inline font-medium text-foreground">
                  {tanggal(po.date)}
                </dd>
              </div>
              <div>
                <dt className="inline text-muted-foreground">
                  Kirim diminta:{" "}
                </dt>
                <dd className="inline font-medium text-foreground">
                  {tanggal(po.requested_delivery_date)}
                </dd>
              </div>
              <div>
                <dt className="inline text-muted-foreground">Dicatat: </dt>
                <dd className="inline text-muted-foreground">
                  {tanggalWaktu(po.created_at)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-col gap-1 rounded-xl border border-border/80 bg-muted/20 p-4 text-sm">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Paperclip aria-hidden className="size-3.5" />
              Lampiran PO
            </p>
            {po.attachment?.name ? (
              <>
                <p className="truncate font-medium" title={po.attachment.name}>
                  {po.attachment.name}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {[
                    po.attachment.mime_type,
                    po.attachment.size_bytes !== undefined &&
                    po.attachment.size_bytes !== null
                      ? formatFileSize(po.attachment.size_bytes)
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Metadata lampiran tercatat"}
                </p>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                Tidak ada lampiran tercatat.
              </p>
            )}
          </div>

          <div className="flex flex-col justify-between gap-1 rounded-xl border border-border/80 bg-muted/20 p-4 text-sm tabular-nums">
            <p className="text-xs font-medium text-muted-foreground">
              Nilai PO Pelanggan
            </p>
            <p className="text-base font-semibold text-primary">
              {rupiah(po.total_amount)}
            </p>
            <p className="text-xs text-muted-foreground">
              {poLines.length} baris item · PPN {rupiah(po.tax_amount)}
            </p>
          </div>
        </CardContent>

        {isActionable && (
          <CardContent className="border-t border-border/80">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <h3 className="text-sm font-semibold">
                    Pemeriksaan Kelayakan (Harga, Stok &amp; Tagihan Jatuh
                    Tempo)
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Pratinjau real-time sebelum validasi server. Tombol Validasi
                    PO maupun Buat SO dari PO akan memeriksa ulang aturan ini di
                    server.
                  </p>
                </div>
                {po.status === "VALIDASI" && (
                  <Badge variant="secondary">Lolos validasi server</Badge>
                )}
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <CheckRow
                  loading={master.isPending}
                  ok={validationPreview.priceOk}
                  title="Item & Harga Satuan"
                  detail={
                    master.isPending
                      ? "Memeriksa katalog master item…"
                      : validationPreview.priceOk
                        ? `Seluruh ${poLines.length} baris item aktif dan memiliki harga satuan valid.`
                        : `${validationPreview.invalidPriceCount} baris memiliki item nonaktif atau harga tidak valid.`
                  }
                />
                <CheckRow
                  loading={balances.isPending}
                  ok={validationPreview.stockOk}
                  title="Ketersediaan Stok Unit"
                  detail={
                    balances.isPending
                      ? "Memeriksa saldo stok PT aktif…"
                      : validationPreview.stockOk
                        ? "Stok unit saat ini mencukupi seluruh permintaan item pada PO."
                        : `Stok kurang pada ${validationPreview.stockShortages
                            .slice(0, 2)
                            .map(
                              (s) =>
                                `${s.label} (minta ${formatQty(s.requested)}, tersedia ${formatQty(s.available)} ${unitLabel(s.uom)})`
                            )
                            .join("; ")}${validationPreview.stockShortages.length > 2 ? "…" : "."}`
                  }
                />
                <CheckRow
                  ok={validationPreview.overdueOk}
                  title="Tagihan Jatuh Tempo"
                  detail={
                    validationPreview.overdueOk
                      ? "Pelanggan tidak memiliki invoice AR jatuh tempo yang belum lunas."
                      : `Pelanggan memiliki ${validationPreview.overdueCount} invoice jatuh tempo dengan sisa ${rupiah(centsToDecimal(validationPreview.overdueTotalCents))}.`
                  }
                />
              </div>
            </div>
          </CardContent>
        )}

        <CardContent flush className="border-t border-border/80">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Jumlah</TableHead>
                {hasLineVat && <TableHead>Kode PPN</TableHead>}
                <TableHead className="text-right">Harga Satuan</TableHead>
                {hasLineVat && <TableHead className="text-right">DPP</TableHead>}
                {hasLineVat && <TableHead className="text-right">PPN</TableHead>}
                <TableHead className="text-right">Subtotal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {poLines.map((line, idx) => {
                const itemInfo = itemById.get(line.item_id)
                return (
                  <TableRow key={`${line.item_id}-${line.uom}-${idx}`}>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">
                          {itemInfo
                            ? `${itemInfo.sku} - ${itemInfo.name}`
                            : `Item #${line.item_id}`}
                        </span>
                        {line.tax_reason && (
                          <span className="text-xs text-muted-foreground">
                            Override PPN: {line.tax_reason}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {line.qty} {unitLabel(line.uom)}
                    </TableCell>
                    {hasLineVat && (
                      <TableCell>
                        <VatBadge code={line.tax_code} compact />
                      </TableCell>
                    )}
                    <TableCell className="text-right tabular-nums">
                      {rupiah(line.unit_price)}
                    </TableCell>
                    {hasLineVat && (
                      <TableCell className="text-right tabular-nums">
                        {line.dpp !== null && line.dpp !== undefined
                          ? rupiah(line.dpp)
                          : "-"}
                      </TableCell>
                    )}
                    {hasLineVat && (
                      <TableCell className="text-right tabular-nums">
                        {line.tax_amount !== null &&
                        line.tax_amount !== undefined
                          ? rupiah(line.tax_amount)
                          : "-"}
                      </TableCell>
                    )}
                    <TableCell className="text-right font-medium tabular-nums">
                      {rupiah(line.subtotal)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {hasExemptLine && (
            <p className="border-t border-border/75 bg-muted/25 px-(--card-padding) py-2.5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                Catatan verifikasi SKU:
              </span>{" "}
              {POULTRY_EXEMPT_SKU_NOTE}
            </p>
          )}
        </CardContent>

        <CardFooter className="flex-wrap items-center justify-between gap-4">
          <dl className="flex flex-wrap gap-x-8 gap-y-2 tabular-nums">
            <div>
              <dt className="text-xs text-muted-foreground">Subtotal</dt>
              <dd className="text-sm font-medium">
                {rupiah(centsToDecimal(subtotalCents))}
              </dd>
            </div>
            {hasLineVat && (
              <div>
                <dt className="text-xs text-muted-foreground">Total DPP</dt>
                <dd className="text-sm font-medium">
                  {rupiah(centsToDecimal(totalDppCents))}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-xs text-muted-foreground">PPN Keluaran</dt>
              <dd className="text-sm font-medium">
                {rupiah(centsToDecimal(taxCents))}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Total PO</dt>
              <dd className="text-xl font-semibold tracking-[-0.02em] text-primary">
                {rupiah(po.total_amount)}
              </dd>
            </div>
          </dl>

          {canOperate && isActionable && (
            <Button
              loading={action.isPending && pendingAction === "convert"}
              disabled={action.isPending}
              onClick={runConvert}
            >
              <ShoppingBag aria-hidden data-icon="inline-start" />
              Buat SO dari PO Pelanggan
            </Button>
          )}
        </CardFooter>
      </Card>

      <Dialog
        open={rejectOpen}
        onOpenChange={(next) => {
          if (action.isPending) return
          setRejectOpen(next)
          if (!next) setRejectReason("")
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tolak PO Pelanggan</DialogTitle>
            <DialogDescription>
              Tuliskan alasan penolakan untuk PO{" "}
              <span className="font-mono font-semibold text-foreground">
                {po.po_number}
              </span>
              . Setelah ditolak, PO ini tidak dapat dinaikkan menjadi Sales
              Order.
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="cpo-reject-reason">
              Alasan Penolakan
            </FieldLabel>
            <Textarea
              id="cpo-reject-reason"
              rows={3}
              maxLength={255}
              placeholder="Contoh: Harga tidak sesuai daftar terbaru atau jadwal kirim tidak dapat dipenuhi."
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
            />
            <FieldDescription className="text-right tabular-nums">
              {rejectReason.length} / 255 karakter
            </FieldDescription>
          </Field>
          <ErrorMessage error={action.error} />
          <DialogFooter showCloseButton>
            <Button
              type="button"
              variant="destructive"
              loading={action.isPending && pendingAction === "reject"}
              disabled={!rejectReason.trim()}
              onClick={runReject}
            >
              Konfirmasi Penolakan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
