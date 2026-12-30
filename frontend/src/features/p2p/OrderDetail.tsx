import {
  DocumentPreview,
  type PrintDocument,
} from "@/components/DocumentPreview"
import { useState, useRef } from "react"
import documentLogo from "@/assets/bangkit-erp-placeholder-logo.svg"
import { BrandMark } from "@/components/layout/Brand"
import {
  AlertTriangle,
  ArrowSwapHorizontal,
  ArrowUpRight,
  Check,
  Copy,
  Pen,
  Printer,
  XCircle,
} from "@/components/icons"
import { differenceInCalendarDays } from "date-fns"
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
import { Field, FieldLabel } from "@/components/ui/field"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { ConfirmAction } from "@/components/layout/ConfirmAction"
import { ErrorMessage } from "@/components/layout/feedback"
import { InfoTooltip } from "@/components/layout/PageGuide"
import { DueDateBadge, StatusBadge } from "@/components/layout/StatusBadge"
import { VatBadge } from "@/components/layout/VatBadge"
import { hasFullAccess, type Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import {
  auditActionLabels,
  formatCodeLabel,
  formatPeriod,
  parseIsoDate,
  paymentMethodLabels,
  rupiah,
  statusLabels,
  tanggal,
  tanggalWaktu,
  today,
  unitLabel,
} from "@/utils/format"
import { POULTRY_EXEMPT_SKU_NOTE, vatShortLabel } from "@/utils/vat"
import { ConvertIntercompanyPoDialog } from "@/features/o2c/O2cDialogs"
import { canOperateSales, type SalesOrder } from "@/features/o2c/queries"
import { InvoiceForm, PaymentForm, ReceiptForm } from "./OrderTransactionForms"
import { type Order, useDownload, useSave } from "./queries"

function invoiceDueBucket(dueDate: string | null | undefined) {
  const parsedDue = parseIsoDate(dueDate)
  const parsedToday = parseIsoDate(today())
  if (!parsedDue || !parsedToday) return 2
  const days = differenceInCalendarDays(parsedDue, parsedToday)
  if (days < 0) return 0
  return days <= 7 ? 1 : 2
}

function toCents(amount: string | number | null | undefined) {
  if (amount === null || amount === undefined || amount === "") return 0n
  const normalized =
    typeof amount === "number" ? amount.toFixed(2) : String(amount).trim()
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return 0n
  const [whole, fraction = ""] = normalized.split(".")
  return (
    BigInt(whole || "0") * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2))
  )
}

function centsToDecimal(cents: bigint) {
  const safe = cents < 0n ? 0n : cents
  return `${safe / 100n}.${String(safe % 100n).padStart(2, "0")}`
}

const lifecycleSteps = [
  { key: "DRAFT", label: "Draf" },
  { key: "PENDING_APPROVAL", label: "Persetujuan" },
  { key: "APPROVED", label: "Disetujui" },
  { key: "PARTIAL_RECEIVED", label: "Penerimaan" },
  { key: "RECEIVED", label: "Diterima" },
] as const

function LifecycleBar({ status }: { status: string }) {
  if (status === "REJECTED" || status === "CANCELLED") return null
  const currentIndex = lifecycleSteps.findIndex((step) => step.key === status)
  if (currentIndex < 0) return null

  return (
    <ol
      aria-label="Tahapan Purchase Order"
      data-screen-only
      className="grid grid-cols-5 gap-2 border-b border-hairline bg-elevated/60 px-(--card-padding) py-4"
    >
      {lifecycleSteps.map((step, index) => {
        const done = index < currentIndex || status === "RECEIVED"
        const current = index === currentIndex && status !== "RECEIVED"
        return (
          <li key={step.key} className="flex items-center gap-2 text-xs">
            <span
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-full border text-xs leading-none font-semibold transition-colors",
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

export function OrderDetail({
  unit,
  order,
  role,
  inbox,
  convertedSalesOrder,
  onOpenSalesOrder,
  onDuplicate,
  onRevise,
}: {
  unit: number
  order: Order
  role: Role
  inbox: boolean
  convertedSalesOrder?: SalesOrder
  onOpenSalesOrder?: (salesOrderId: number) => void
  onDuplicate?: (order: Order) => void
  onRevise?: (order: Order) => void
}) {
  const save = useSave(unit)
  const download = useDownload(unit)
  const printDialog = useRef<HTMLDialogElement>(null)
  const [invoiceDocument, setInvoiceDocument] = useState<PrintDocument | null>(
    null
  )
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState("")
  const [convertOpen, setConvertOpen] = useState(false)

  const canConvertInbox =
    inbox &&
    canOperateSales(role) &&
    !convertedSalesOrder &&
    ["APPROVED", "PARTIAL_RECEIVED", "RECEIVED"].includes(order.status)

  const canOrder = role === "ADMIN_UNIT" || hasFullAccess(role)
  const canApprove = role === "APPROVER" || hasFullAccess(role)
  const canFinance = canOrder || role === "FINANCE_HOLDING"
  const path = `/purchase-orders/${order.id}`
  const active = ["APPROVED", "PARTIAL_RECEIVED", "RECEIVED"].includes(
    order.status
  )
  const canRevise =
    !inbox &&
    canOrder &&
    ["DRAFT", "REJECTED"].includes(order.status) &&
    Boolean(onRevise)
  const isMobileApproval =
    !inbox && canApprove && order.status === "PENDING_APPROVAL"
  const isCashTerm = (order.payment_term?.days ?? 1) === 0

  const receiptsCount = order.receipts?.length ?? 0
  const invoicesCount = order.invoices?.length ?? 0
  const auditCount = order.audit_logs?.length ?? 0
  const hasLineVat = order.items.some((item) => Boolean(item.tax_code))
  const totalDppCents = order.items.reduce(
    (sum, item) => sum + toCents(item.dpp),
    0n
  )
  const hasExemptItem = order.items.some((item) => item.tax_code === "EXEMPT")
  const itemNameById = new Map(
    order.items.map((item) => [item.item_id, item.item_name])
  )

  const printOrder: PrintDocument = {
    pdfPath: `/purchase-orders/${order.id}/pdf`,
    title: "Purchase Order",
    number: order.po_number,
    issuer: order.business_unit?.name ?? order.buyer_name,
    logo: order.business_unit?.logo_path || documentLogo,
    address: order.business_unit?.address,
    npwp: order.business_unit?.npwp,
    details: [
      ["Tanggal", tanggal(order.order_date)],
      ["Vendor", order.vendor?.name ?? order.vendor_name ?? "-"],
      ["Status", statusLabels[order.status] ?? formatCodeLabel(order.status)],
    ],
    rows: order.items.map((item) => [
      item.item_name,
      item.qty + " " + unitLabel(item.uom),
      rupiah(item.unit_price),
      rupiah(item.subtotal),
    ]),
    totals: [],
    notes: order.notes,
    signatures: [
      "Dibuat oleh: " + (order.creator_name ?? "-"),
      "Disetujui oleh: " + (order.approver_name ?? "-"),
    ],
  }
  if (order.subtotal !== undefined)
    printOrder.totals.push(["Subtotal", rupiah(order.subtotal)])
  if (order.tax_amount !== undefined)
    printOrder.totals.push(["Pajak", rupiah(order.tax_amount)])
  printOrder.totals.push(["Total", rupiah(order.total_amount)])

  function submitReject() {
    if (!rejectReason.trim()) return
    save.mutate(
      {
        path: path + "/transition",
        body: { action: "reject", reason: rejectReason.trim() },
      },
      {
        onSuccess: () => {
          setRejectOpen(false)
          setRejectReason("")
        },
      }
    )
  }

  return (
    <div
      className={cn("flex flex-col gap-6", isMobileApproval && "pb-20 sm:pb-0")}
    >
      <DocumentPreview
        unit={unit}
        data={invoiceDocument ?? printOrder}
        dialogRef={printDialog}
        onClose={() => setInvoiceDocument(null)}
      />
      {order.status === "REJECTED" && order.rejection_reason && (
        <Alert variant="destructive" data-screen-only>
          <AlertTriangle aria-hidden />
          <AlertTitle>Purchase Order ditolak</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{order.rejection_reason}</span>
            {canRevise && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onRevise?.(order)}
              >
                <Pen aria-hidden data-icon="inline-start" />
                Revisi &amp; Ajukan Ulang
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      <Card className="print:overflow-visible">
        <CardHeader>
          <div className="flex items-start gap-3">
            {order.business_unit?.logo_path ? (
              <img
                className="size-11 shrink-0 rounded-lg bg-card object-contain p-1 ring-1 ring-hairline ring-inset print:size-12 print:bg-transparent print:p-0 print:ring-0"
                src={order.business_unit.logo_path}
                alt={order.business_unit.name ?? "Bangkit Corp"}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <BrandMark className="size-10 shrink-0 print:size-12" />
            )}
            <div className="flex min-w-0 flex-col gap-1">
              <p className="hidden text-xs font-semibold tracking-wide text-muted-foreground uppercase print:block">
                Purchase Order
              </p>
              <CardTitle className="text-lg">
                {order.business_unit?.name ?? order.buyer_name}
              </CardTitle>
              {order.business_unit?.address && (
                <p className="text-sm whitespace-pre-line text-muted-foreground">
                  {order.business_unit.address}
                </p>
              )}
              {order.business_unit?.npwp && (
                <p className="text-xs text-muted-foreground">
                  NPWP {order.business_unit.npwp}
                </p>
              )}
            </div>
          </div>
          {inbox ? (
            <CardAction data-screen-only>
              {convertedSalesOrder && onOpenSalesOrder && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenSalesOrder(convertedSalesOrder.id)}
                >
                  Buka {convertedSalesOrder.number}
                  <ArrowUpRight aria-hidden data-icon="inline-end" />
                </Button>
              )}
              {canConvertInbox && (
                <Button size="sm" onClick={() => setConvertOpen(true)}>
                  <ArrowSwapHorizontal aria-hidden data-icon="inline-start" />
                  Konversi ke Sales Order
                </Button>
              )}
            </CardAction>
          ) : (
            <CardAction data-screen-only>
              {canOrder && onDuplicate && (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onDuplicate(order)}
                      />
                    }
                  >
                    <Copy aria-hidden data-icon="inline-start" /> Duplikat
                  </TooltipTrigger>
                  <TooltipContent>
                    Salin vendor, termin, dan seluruh item ke draf PO baru
                  </TooltipContent>
                </Tooltip>
              )}
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => printDialog.current?.showModal()}
                    />
                  }
                >
                  <Printer aria-hidden data-icon="inline-start" /> Pratinjau PDF
                </TooltipTrigger>
                <TooltipContent>
                  Membuka tampilan cetak dengan kop surat PT, NPWP, dan kolom
                  tanda tangan
                </TooltipContent>
              </Tooltip>
            </CardAction>
          )}
        </CardHeader>

        <LifecycleBar status={order.status} />

        <CardContent className="grid gap-6 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-muted-foreground">
              Nomor PO
            </p>
            <h3 className="font-heading text-lg leading-6 font-semibold tracking-tight text-ink-strong">
              {order.po_number}
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>{tanggal(order.order_date)}</span>
              <StatusBadge status={order.status} />
              {(inbox || order.is_intercompany) && (
                <Badge variant="intercompany">Intercompany</Badge>
              )}
              {order.status === "PENDING_APPROVAL" && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  ({order.approval_count}/{order.required_approvals}{" "}
                  persetujuan)
                </span>
              )}
            </div>
            <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {order.expected_delivery_date && (
                <div>
                  <dt className="inline">Estimasi pengiriman: </dt>
                  <dd className="inline font-medium text-foreground">
                    {tanggal(order.expected_delivery_date)}
                  </dd>
                </div>
              )}
              {order.purchase_request_number && (
                <div>
                  <dt className="inline">Ref. PR: </dt>
                  <dd className="inline font-medium text-foreground">
                    {order.purchase_request_number}
                  </dd>
                </div>
              )}
              {order.legacy_po_ref && (
                <div>
                  <dt className="inline">Ref. PO lama: </dt>
                  <dd className="inline font-medium text-foreground">
                    {order.legacy_po_ref}
                  </dd>
                </div>
              )}
            </dl>
          </div>
          {order.vendor && (
            <div className="surface-inset flex flex-col gap-1 p-4 text-sm print:bg-transparent print:ring-0">
              <p className="text-xs font-medium text-muted-foreground">
                Vendor
              </p>
              <p className="font-semibold">{order.vendor.name}</p>
              {order.vendor.address && (
                <p className="text-xs whitespace-pre-line text-muted-foreground">
                  {order.vendor.address}
                </p>
              )}
              {order.vendor.npwp && (
                <p className="text-xs text-muted-foreground">
                  NPWP {order.vendor.npwp}
                </p>
              )}
              {order.payment_term && (
                <p className="mt-1 text-xs">
                  Termin pembayaran:{" "}
                  <span className="font-semibold text-foreground">
                    {order.payment_term.name}
                  </span>
                </p>
              )}
            </div>
          )}
        </CardContent>

        <CardContent flush>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Dipesan</TableHead>
                <TableHead data-screen-only>Diterima</TableHead>
                {hasLineVat && <TableHead>Kode PPN</TableHead>}
                <TableHead className="text-right">Harga Satuan</TableHead>
                {hasLineVat && (
                  <TableHead className="text-right">DPP</TableHead>
                )}
                {hasLineVat && (
                  <TableHead className="text-right">PPN</TableHead>
                )}
                <TableHead className="text-right">Subtotal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {order.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium">{item.item_name}</span>
                      {item.tax_reason && (
                        <span className="text-xs text-muted-foreground">
                          Penyesuaian PPN: {item.tax_reason}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {item.qty} {unitLabel(item.uom)}
                  </TableCell>
                  <TableCell data-screen-only className="tabular-nums">
                    {item.qty_received} {unitLabel(item.uom)}
                  </TableCell>
                  {hasLineVat && (
                    <TableCell>
                      <VatBadge code={item.tax_code} compact />
                    </TableCell>
                  )}
                  <TableCell className="text-right tabular-nums">
                    {rupiah(item.unit_price)}
                  </TableCell>
                  {hasLineVat && (
                    <TableCell className="text-right tabular-nums">
                      {item.dpp !== null && item.dpp !== undefined
                        ? rupiah(item.dpp)
                        : "-"}
                    </TableCell>
                  )}
                  {hasLineVat && (
                    <TableCell className="text-right tabular-nums">
                      {item.tax_amount !== null && item.tax_amount !== undefined
                        ? rupiah(item.tax_amount)
                        : "-"}
                    </TableCell>
                  )}
                  <TableCell className="text-right font-medium tabular-nums">
                    {rupiah(item.subtotal)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {hasExemptItem && (
            <p className="border-t border-hairline bg-elevated/60 px-(--card-padding) py-3 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                Catatan verifikasi SKU:
              </span>{" "}
              {POULTRY_EXEMPT_SKU_NOTE}
            </p>
          )}
        </CardContent>

        {order.notes && (
          <CardContent className="border-t border-hairline pt-4">
            <p className="text-xs font-medium text-muted-foreground">Catatan</p>
            <p className="mt-1 text-sm whitespace-pre-line">{order.notes}</p>
          </CardContent>
        )}

        <CardFooter className="flex-wrap items-end justify-between gap-4">
          <dl className="flex flex-wrap gap-x-8 gap-y-2 tabular-nums">
            {order.subtotal !== undefined && (
              <div>
                <dt className="text-xs text-muted-foreground">Subtotal</dt>
                <dd className="text-sm font-medium">
                  {rupiah(order.subtotal)}
                </dd>
              </div>
            )}
            {hasLineVat && (
              <div>
                <dt className="text-xs text-muted-foreground">Total DPP</dt>
                <dd className="text-sm font-medium">
                  {rupiah(centsToDecimal(totalDppCents))}
                </dd>
              </div>
            )}
            {order.tax_amount !== undefined && (
              <div>
                <dt className="text-xs text-muted-foreground">PPN</dt>
                <dd className="text-sm font-medium">
                  {rupiah(order.tax_amount)}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-xs text-muted-foreground">Total PO</dt>
              <dd className="font-heading text-lg leading-6 font-semibold tracking-tight text-primary tabular-nums">
                {rupiah(order.total_amount)}
              </dd>
            </div>
          </dl>
          {!inbox && (
            <div data-screen-only className="flex flex-wrap gap-2">
              {canRevise && (
                <Button
                  variant="outline"
                  disabled={save.isPending}
                  onClick={() => onRevise?.(order)}
                >
                  <Pen aria-hidden data-icon="inline-start" />
                  {order.status === "REJECTED" ? "Revisi PO" : "Ubah Draf"}
                </Button>
              )}
              {canOrder && order.status === "DRAFT" && (
                <Button
                  loading={save.isPending}
                  onClick={() =>
                    save.mutate({
                      path: path + "/transition",
                      body: { action: "submit" },
                    })
                  }
                >
                  Ajukan
                </Button>
              )}
              {canApprove && order.status === "PENDING_APPROVAL" && (
                <>
                  <Button
                    loading={save.isPending}
                    onClick={() =>
                      save.mutate({
                        path: path + "/transition",
                        body: { action: "approve" },
                      })
                    }
                  >
                    <Check aria-hidden data-icon="inline-start" />
                    Setujui
                  </Button>
                  <Button
                    variant="destructive-outline"
                    disabled={save.isPending}
                    onClick={() => setRejectOpen(true)}
                  >
                    <XCircle aria-hidden data-icon="inline-start" />
                    Tolak
                  </Button>
                </>
              )}
              {canOrder &&
                ["DRAFT", "PENDING_APPROVAL", "REJECTED"].includes(
                  order.status
                ) && (
                  <ConfirmAction
                    label="Batalkan PO"
                    title="Batalkan Purchase Order?"
                    description={`${order.po_number} akan ditandai sebagai dibatalkan.`}
                    disabled={save.isPending}
                    onConfirm={() =>
                      save.mutateAsync({
                        path: path + "/transition",
                        body: { action: "cancel" },
                      })
                    }
                  />
                )}
            </div>
          )}
        </CardFooter>

        {!inbox && (
          <CardContent className="hidden border-t pt-8 print:grid print:grid-cols-2 print:gap-12">
            <div className="flex flex-col gap-12 text-sm">
              <p className="text-xs text-muted-foreground">Disiapkan oleh</p>
              <div className="border-t pt-1.5">
                <p className="font-medium">{order.creator_name ?? "Admin"}</p>
                <p className="text-xs text-muted-foreground">
                  {tanggal(order.order_date)}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-12 text-sm">
              <p className="text-xs text-muted-foreground">Disetujui oleh</p>
              <div className="border-t pt-1.5">
                <p className="font-medium">
                  {order.approver_name ?? "Menunggu persetujuan"}
                </p>
                {order.approved_at && (
                  <p className="text-xs text-muted-foreground">
                    {tanggalWaktu(order.approved_at)}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {!inbox && (
        <div data-screen-only className="flex flex-col gap-4">
          <ErrorMessage error={save.error ?? download.error} />
          <Tabs defaultValue={active ? "receipts" : "audit"} className="gap-4">
            <TabsList aria-label="Aktivitas Purchase Order">
              {active && (
                <>
                  <TabsTrigger value="receipts">
                    Penerimaan Barang ({receiptsCount})
                  </TabsTrigger>
                  <TabsTrigger value="invoices">
                    Invoice &amp; Pembayaran ({invoicesCount})
                  </TabsTrigger>
                </>
              )}
              <TabsTrigger value="audit">
                Riwayat Aktivitas ({auditCount})
              </TabsTrigger>
            </TabsList>
            {active && (
              <>
                <TabsContent value="receipts" keepMounted>
                  <Card>
                    <CardHeader>
                      <CardTitle className="inline-flex items-center gap-1.5">
                        Penerimaan barang (GR)
                        <InfoTooltip
                          label="Tentang penerimaan barang"
                          text="Konfirmasi 3-way matching untuk mencocokkan PO, barang diterima, dan invoice vendor."
                        />
                      </CardTitle>
                      <CardDescription>
                        Konfirmasi penerimaan barang dan referensi Surat Jalan.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                      {order.receipts?.length ? (
                        <ul className="grid gap-2 text-sm">
                          {order.receipts.map((receipt) => (
                            <li
                              key={receipt.id}
                              className="surface-subcard flex flex-col gap-1 px-4 py-3"
                            >
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="font-semibold">
                                  {receipt.gr_number}
                                </span>
                                <span className="text-muted-foreground">
                                  {tanggal(receipt.received_date)}
                                </span>
                                {receipt.vendor_delivery_note_no && (
                                  <Badge variant="outline">
                                    SJ: {receipt.vendor_delivery_note_no}
                                  </Badge>
                                )}
                              </div>
                              {receipt.notes && (
                                <p className="text-xs text-muted-foreground">
                                  {receipt.notes}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Belum ada penerimaan barang. Catat konfirmasi
                          penerimaan sebagian atau lengkap di bawah.
                        </p>
                      )}
                      {canOrder && order.status !== "RECEIVED" && (
                        <ReceiptForm
                          lines={order.items}
                          path={path + "/goods-receipts"}
                          save={save}
                        />
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
                <TabsContent value="invoices" keepMounted>
                  <Card>
                    <CardHeader>
                      <CardTitle className="inline-flex items-center gap-1.5">
                        Invoice &amp; pembayaran
                        <InfoTooltip
                          label="Tentang aturan invoice dan pembayaran"
                          text="Pembayaran reguler memerlukan barang diterima lengkap. Termin Tunai/COD atau Uang Muka (DP) diperbolehkan pada PO yang disetujui dengan pencatatan riwayat aktivitas."
                        />
                      </CardTitle>
                      <CardDescription>
                        Tagihan vendor, tanggal jatuh tempo, dan riwayat
                        pembayaran.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                      {!order.invoices?.length && (
                        <p className="text-sm text-muted-foreground">
                          Belum ada invoice yang tercatat.
                        </p>
                      )}
                      {order.invoices?.map((invoice) => {
                        const canPay =
                          canFinance && invoice.payment_status !== "PAID"
                        const preReceipt = order.status !== "RECEIVED"
                        const invoicedCents = toCents(invoice.total_amount)
                        const paidCents = toCents(invoice.paid_amount)
                        const remainingCents = invoicedCents - paidCents
                        const paidPct =
                          invoicedCents > 0n
                            ? Math.min(
                                100,
                                Math.round(
                                  Number((paidCents * 1000n) / invoicedCents) /
                                    10
                                )
                              )
                            : 0

                        return (
                          <Card key={invoice.id}>
                            <CardHeader>
                              <div className="flex flex-col gap-1">
                                <CardTitle>{invoice.invoice_number}</CardTitle>
                                <CardDescription className="flex flex-wrap items-center gap-2">
                                  {invoice.payment_status === "PAID" ? (
                                    <span className="text-xs text-muted-foreground tabular-nums">
                                      JT {tanggal(invoice.due_date)}
                                    </span>
                                  ) : (
                                    <DueDateBadge
                                      bucket={invoiceDueBucket(invoice.due_date)}
                                      label={`Jatuh tempo ${tanggal(invoice.due_date)}`}
                                    />
                                  )}
                                  <StatusBadge
                                    status={invoice.payment_status}
                                  />
                                  {invoice.tax_amount !== null &&
                                    invoice.tax_amount !== undefined && (
                                      <Badge
                                        variant={
                                          invoice.input_tax_creditable
                                            ? "success"
                                            : "outline"
                                        }
                                      >
                                        {invoice.input_tax_creditable
                                          ? "PPN Masukan Dikreditkan"
                                          : "PPN Masukan Tidak Dikreditkan"}
                                      </Badge>
                                    )}
                                </CardDescription>
                                {(invoice.tax_invoice_number ||
                                  invoice.tax_invoice_date) && (
                                  <p className="text-xs text-muted-foreground tabular-nums">
                                    Faktur Pajak:{" "}
                                    <span className="font-medium text-foreground">
                                      {invoice.tax_invoice_number ?? "-"}
                                    </span>
                                    {invoice.tax_invoice_date && (
                                      <>
                                        {" "}
                                        · {tanggal(invoice.tax_invoice_date)}
                                      </>
                                    )}
                                  </p>
                                )}
                              </div>
                              <CardAction>
                                <div className="flex flex-wrap items-center gap-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setInvoiceDocument({
                                        pdfPath: `/invoices/${invoice.id}/pdf`,
                                        title: "Ringkasan Invoice Vendor",
                                        number: invoice.invoice_number,
                                        issuer: printOrder.issuer,
                                        address: printOrder.address,
                                        npwp: printOrder.npwp,
                                        details: [
                                          [
                                            "Vendor",
                                            order.vendor?.name ??
                                              order.vendor_name ??
                                              "-",
                                          ],
                                          ["PO", order.po_number],
                                          [
                                            "Tanggal",
                                            invoice.invoice_date
                                              ? tanggal(invoice.invoice_date)
                                              : "-",
                                          ],
                                          [
                                            "Jatuh tempo",
                                            tanggal(invoice.due_date),
                                          ],
                                        ],
                                        columns: [
                                          "Barang",
                                          "Kode pajak",
                                          "DPP",
                                          "PPN",
                                        ],
                                        rows: invoice.tax_lines?.length
                                          ? invoice.tax_lines.map((line) => [
                                              itemNameById.get(line.item_id) ??
                                                "Item #" + line.item_id,
                                              vatShortLabel(line.tax_code),
                                              rupiah(line.dpp),
                                              rupiah(line.tax_amount),
                                            ])
                                          : undefined,
                                        notes: invoice.tax_invoice_number
                                          ? "Nomor faktur pajak: " +
                                            invoice.tax_invoice_number
                                          : undefined,
                                        totals: [
                                          [
                                            "Total invoice",
                                            rupiah(invoice.total_amount),
                                          ],
                                          [
                                            "Dibayar",
                                            rupiah(invoice.paid_amount),
                                          ],
                                          [
                                            "Sisa",
                                            rupiah(
                                              centsToDecimal(remainingCents)
                                            ),
                                          ],
                                        ],
                                      })
                                      printDialog.current?.showModal()
                                    }}
                                  >
                                    <Printer
                                      aria-hidden
                                      data-icon="inline-start"
                                    />
                                    Pratinjau PDF
                                  </Button>
                                  {invoice.has_attachment && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() =>
                                        download.mutate({
                                          path: `/invoices/${invoice.id}/attachment`,
                                          name: "invoice",
                                        })
                                      }
                                    >
                                      Unduh lampiran
                                    </Button>
                                  )}
                                </div>
                              </CardAction>
                            </CardHeader>
                            <CardContent className="flex flex-col gap-4">
                              {(invoice.dpp !== null &&
                                invoice.dpp !== undefined) ||
                              (invoice.tax_amount !== null &&
                                invoice.tax_amount !== undefined) ? (
                                <dl className="surface-inset grid grid-cols-2 gap-3 px-4 py-3 text-xs tabular-nums sm:grid-cols-3">
                                  <div>
                                    <dt className="text-muted-foreground">
                                      DPP
                                    </dt>
                                    <dd className="font-semibold text-foreground">
                                      {rupiah(invoice.dpp)}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="text-muted-foreground">
                                      PPN Masukan
                                    </dt>
                                    <dd className="font-semibold text-foreground">
                                      {rupiah(invoice.tax_amount)}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="text-muted-foreground">
                                      Masa pajak
                                    </dt>
                                    <dd className="font-medium text-foreground">
                                      {formatPeriod(
                                        invoice.tax_invoice_date ??
                                          invoice.invoice_date
                                      )}
                                    </dd>
                                  </div>
                                </dl>
                              ) : null}
                              {invoice.tax_lines &&
                                invoice.tax_lines.length > 0 && (
                                  <div className="flex flex-col gap-1.5">
                                    <p className="text-xs font-medium text-muted-foreground">
                                      Rincian PPN per baris
                                    </p>
                                    <div className="flex flex-col gap-1">
                                      {invoice.tax_lines.map((taxLine, idx) => (
                                        <div
                                          key={`${taxLine.purchase_order_item_id}-${idx}`}
                                          className="surface-inset flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                                        >
                                          <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-medium">
                                              {itemNameById.get(
                                                taxLine.item_id
                                              ) ?? `Item #${taxLine.item_id}`}
                                            </span>
                                            <VatBadge
                                              code={taxLine.tax_code}
                                              compact
                                            />
                                            {taxLine.tax_reason && (
                                              <span className="text-muted-foreground">
                                                · {taxLine.tax_reason}
                                              </span>
                                            )}
                                          </div>
                                          <div className="flex items-center gap-3 text-muted-foreground tabular-nums">
                                            <span>
                                              DPP {rupiah(taxLine.dpp)}
                                            </span>
                                            <span>
                                              PPN {rupiah(taxLine.tax_amount)}
                                            </span>
                                            <span className="font-medium text-foreground">
                                              {rupiah(taxLine.gross)}
                                            </span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              <div className="flex flex-col gap-2">
                                <dl className="grid grid-cols-3 gap-4 tabular-nums">
                                  <div>
                                    <dt className="text-xs text-muted-foreground">
                                      Ditagihkan
                                    </dt>
                                    <dd className="font-semibold">
                                      {rupiah(invoice.total_amount)}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="text-xs text-muted-foreground">
                                      Dibayar ({paidPct}%)
                                    </dt>
                                    <dd className="font-semibold">
                                      {rupiah(invoice.paid_amount)}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt className="text-xs text-muted-foreground">
                                      Sisa tagihan
                                    </dt>
                                    <dd className="font-semibold text-primary">
                                      {rupiah(centsToDecimal(remainingCents))}
                                    </dd>
                                  </div>
                                </dl>
                                <Progress
                                  value={paidPct}
                                  aria-label={`Progres pembayaran invoice ${invoice.invoice_number}`}
                                />
                              </div>
                              {invoice.payments.length > 0 && (
                                <div className="flex flex-col gap-2">
                                  <p className="text-xs font-medium text-muted-foreground">
                                    Riwayat pembayaran
                                  </p>
                                  {invoice.payments.map((payment) => (
                                    <div
                                      key={payment.id}
                                      className="surface-inset flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                                    >
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="tabular-nums">
                                          {tanggal(payment.payment_date)} ·{" "}
                                          <span className="font-semibold">
                                            {rupiah(payment.amount)}
                                          </span>
                                        </span>
                                        {payment.payment_method && (
                                          <Badge variant="secondary">
                                            {paymentMethodLabels[
                                              payment.payment_method
                                            ] ??
                                              formatCodeLabel(
                                                payment.payment_method
                                              )}
                                          </Badge>
                                        )}
                                        {payment.is_advance && (
                                          <Badge variant="warning">
                                            Uang Muka (DP)
                                          </Badge>
                                        )}
                                        {payment.reference_no && (
                                          <span className="text-xs text-muted-foreground">
                                            Ref: {payment.reference_no}
                                          </span>
                                        )}
                                      </div>
                                      {payment.has_proof && (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() =>
                                            download.mutate({
                                              path: `/payments/${payment.id}/proof`,
                                              name: "payment-proof",
                                            })
                                          }
                                        >
                                          Unduh bukti
                                        </Button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                              {canPay && (
                                <PaymentForm
                                  path={`/invoices/${invoice.id}/payments`}
                                  save={save}
                                  preReceipt={preReceipt}
                                  isCashTerm={isCashTerm}
                                />
                              )}
                            </CardContent>
                          </Card>
                        )
                      })}
                      {canFinance && (
                        <>
                          {order.invoices && order.invoices.length > 0 && (
                            <Separator />
                          )}
                          <InvoiceForm
                            order={order}
                            path={path + "/invoices"}
                            save={save}
                          />
                        </>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
              </>
            )}
            <TabsContent value="audit" keepMounted>
              <Card>
                <CardHeader>
                  <CardTitle>Riwayat aktivitas</CardTitle>
                  <CardDescription>
                    Perubahan status, persetujuan, dan catatan pembayaran.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {order.audit_logs?.length ? (
                    <ol className="flex flex-col gap-2 text-sm">
                      {order.audit_logs.map((entry, index) => (
                        <li
                          key={entry.id}
                          className="surface-subcard flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                              {index + 1}
                            </span>
                            <span className="font-medium">
                              {auditActionLabels[entry.action] ??
                                formatCodeLabel(entry.action)}
                            </span>
                            {entry.actor_name && (
                              <span className="text-muted-foreground">
                                oleh {entry.actor_name}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {tanggalWaktu(entry.created_at)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Belum ada riwayat aktivitas tercatat.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      )}

      {isMobileApproval && (
        <div
          data-screen-only
          className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-2 border-t border-hairline bg-card p-3 shadow-(--shadow-overlay) sm:hidden"
        >
          <Button
            size="xl"
            className="flex-1"
            loading={save.isPending}
            onClick={() =>
              save.mutate({
                path: path + "/transition",
                body: { action: "approve" },
              })
            }
          >
            <Check aria-hidden data-icon="inline-start" />
            Setujui PO
          </Button>
          <Button
            size="xl"
            variant="destructive-outline"
            className="flex-1"
            disabled={save.isPending}
            onClick={() => setRejectOpen(true)}
          >
            <XCircle aria-hidden data-icon="inline-start" />
            Tolak
          </Button>
        </div>
      )}

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tolak {order.po_number}</DialogTitle>
            <DialogDescription>
              Tambahkan catatan singkat agar admin unit tahu bagian yang perlu
              diperbaiki.
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="reject-reason">Alasan penolakan</FieldLabel>
            <Textarea
              id="reject-reason"
              rows={3}
              maxLength={1000}
              placeholder="cth. Harga satuan tidak sesuai dengan penawaran vendor pakan terbaru…"
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
            />
          </Field>
          <ErrorMessage error={save.error} />
          <DialogFooter showCloseButton>
            <Button
              variant="destructive"
              loading={save.isPending}
              disabled={!rejectReason.trim()}
              onClick={submitReject}
            >
              Konfirmasi Penolakan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {inbox && (
        <ConvertIntercompanyPoDialog
          unit={unit}
          open={convertOpen}
          onOpenChange={setConvertOpen}
          presetOrder={order}
          onConverted={(salesOrderId) => onOpenSalesOrder?.(salesOrderId)}
        />
      )}
    </div>
  )
}
