import {
  DocumentPreview,
  type PrintDocument,
} from "@/components/DocumentPreview"
import { useMemo, useState, useRef } from "react"
import documentLogo from "@/assets/bangkit-erp-placeholder-logo.svg"
import { BrandMark } from "@/components/layout/Brand"
import { differenceInCalendarDays } from "date-fns"
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Invoice,
  Printer,
  Truck,
  Undo,
  Wallet,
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
import { Progress } from "@/components/ui/progress"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { DueDateBadge, StatusBadge } from "@/components/layout/StatusBadge"
import { VatBadge } from "@/components/layout/VatBadge"
import { useMasterData } from "@/features/master-data/queries"
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import {
  formatCodeLabel,
  formatPeriod,
  parseIsoDate,
  rupiah,
  statusLabels,
  tanggal,
  today,
  unitLabel,
} from "@/utils/format"
import { POULTRY_EXEMPT_SKU_NOTE, vatShortLabel } from "@/utils/vat"
import {
  CreateDeliveryDialog,
  CreatePaymentReceiptDialog,
  CreateReturnDialog,
  CreateSalesInvoiceDialog,
} from "./O2cDialogs"
import {
  canOperateArFinance,
  canOperateSales,
  centsToDecimal,
  type CustomerPurchaseOrder,
  invoicePaymentStatus,
  invoiceRemainingCents,
  type SalesInvoice,
  type SalesOrderDetail as SalesOrderDetailType,
  type SalesOrderStatus,
  type SalesReturn,
  type Shipment,
  type PaymentReceipt,
  toCents,
  useCustomerPurchaseOrderDetail,
} from "./queries"

const lifecycleSteps = [
  { key: "OPEN", label: "Sales Order" },
  { key: "DELIVERED", label: "Terkirim (DO)" },
  { key: "INVOICED", label: "Invoice AR" },
  { key: "PAID", label: "Lunas" },
] as const

function dueBucket(dueDate: string | null | undefined) {
  const parsedDue = parseIsoDate(dueDate)
  const parsedToday = parseIsoDate(today())
  if (!parsedDue || !parsedToday) return 2
  const days = differenceInCalendarDays(parsedDue, parsedToday)
  if (days < 0) return 0
  return days <= 7 ? 1 : 2
}

function O2cLifecycleBar({ status }: { status: SalesOrderStatus }) {
  if (status === "RETURNED") return null
  const mappedIndex =
    status === "OPEN"
      ? 0
      : status === "DELIVERED"
        ? 1
        : status === "INVOICED" || status === "PARTIAL"
          ? 2
          : 3

  return (
    <ol
      aria-label="Tahapan Order to Cash"
      className="grid grid-cols-2 gap-2 border-b border-hairline bg-elevated/60 px-(--card-padding) py-4 sm:grid-cols-4"
    >
      {lifecycleSteps.map((step, index) => {
        const done = index < mappedIndex || status === "PAID"
        const current = index === mappedIndex && status !== "PAID"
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

export function SalesOrderDetail({
  unit,
  unitInfo,
  role,
  order,
  customerName,
  customerPo,
  onOpenCustomerPo,
  shipment,
  salesReturn,
  invoice,
  receipts,
  status,
}: {
  unit: number
  unitInfo?: BusinessUnit
  role: Role
  order: SalesOrderDetailType
  customerName: string
  customerPo?: CustomerPurchaseOrder
  onOpenCustomerPo?: (customerPoId: number) => void
  shipment?: Shipment
  salesReturn?: SalesReturn
  invoice?: SalesInvoice
  receipts: PaymentReceipt[]
  status: SalesOrderStatus
}) {
  const master = useMasterData(unit, true)
  const customerPoQuery = useCustomerPurchaseOrderDetail(
    unit,
    order.customer_purchase_order_id ?? null,
    order.customer_purchase_order_id != null && !customerPo
  )
  const resolvedCustomerPo = customerPo ?? customerPoQuery.data?.data
  const printDialog = useRef<HTMLDialogElement>(null)
  const [invoiceDocument, setInvoiceDocument] = useState<PrintDocument | null>(
    null
  )
  const [deliverOpen, setDeliverOpen] = useState(false)
  const [returnOpen, setReturnOpen] = useState(false)
  const [invoiceOpen, setInvoiceOpen] = useState(false)
  const [receiptOpen, setReceiptOpen] = useState(false)

  const canSales = canOperateSales(role)
  const canFinance = canOperateArFinance(role)

  const itemById = useMemo(
    () => new Map((master.data?.items ?? []).map((item) => [item.id, item])),
    [master.data?.items]
  )

  const taxCents = toCents(order.tax_amount)
  const totalCents = toCents(order.total_amount)
  const subtotalCents = totalCents - taxCents
  const orderLines = Array.isArray(order.items) ? order.items : []
  const hasLineVat = orderLines.some((line) => Boolean(line.tax_code))
  const totalDppCents = orderLines.reduce(
    (sum, line) => sum + toCents(line.dpp),
    0n
  )
  const hasExemptLine = orderLines.some((line) => line.tax_code === "EXEMPT")

  const invoiceStatus = invoice ? invoicePaymentStatus(invoice) : null
  const remainingCents = invoice ? invoiceRemainingCents(invoice) : 0n
  const paidPct =
    invoice && toCents(invoice.total_amount) > 0n
      ? Math.min(
          100,
          Math.round(
            Number(
              (toCents(invoice.paid_amount) * 1000n) /
                toCents(invoice.total_amount)
            ) / 10
          )
        )
      : 0

  const printOrder: PrintDocument = {
    pdfPath: `/sales-orders/${order.id}/pdf`,
    title: "Sales Order",
    number: order.number,
    issuer: unitInfo?.name,
    logo: documentLogo,
    details: [
      ["Tanggal", tanggal(order.date)],
      ["Pelanggan", customerName],
      ["Status", statusLabels[status] ?? formatCodeLabel(status)],
    ],
    rows: (order.items ?? []).map((line) => [
      itemById.get(line.item_id)?.name ?? "Item #" + line.item_id,
      line.qty + " " + unitLabel(line.uom),
      rupiah(line.unit_price),
      rupiah(line.subtotal),
    ]),
    totals: [
      ["Subtotal", rupiah(centsToDecimal(subtotalCents))],
      ["Pajak", rupiah(order.tax_amount)],
      ["Total", rupiah(order.total_amount)],
    ],
  }

  const canDeliver = canSales && !shipment
  const canReturn = canSales && Boolean(shipment) && !salesReturn && !invoice
  const canIssueInvoice =
    canFinance && Boolean(shipment) && !salesReturn && !invoice
  const canReceivePayment =
    canFinance && Boolean(invoice) && remainingCents > 0n

  return (
    <div className="flex flex-col gap-6">
      <DocumentPreview
        unit={unit}
        data={invoiceDocument ?? printOrder}
        dialogRef={printDialog}
        onClose={() => setInvoiceDocument(null)}
      />
      {salesReturn && (
        <Alert variant="destructive">
          <AlertTriangle aria-hidden />
          <AlertTitle>
            Pengiriman diretur sebelum invoice ({salesReturn.number})
          </AlertTitle>
          <AlertDescription>
            Diretur pada {tanggal(salesReturn.date)} — {salesReturn.reason}.
            Penerbitan invoice AR dinonaktifkan permanen untuk pengiriman ini.
          </AlertDescription>
        </Alert>
      )}

      <Card className="print:overflow-visible">
        <CardHeader>
          <div className="flex items-start gap-3">
            <BrandMark className="size-10 shrink-0 print:size-12" />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Sales Order
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-lg tabular-nums">
                  {order.number}
                </CardTitle>
                {unitInfo && <Badge variant="secondary">{unitInfo.code}</Badge>}
                <StatusBadge status={status} />
              </div>
              <CardDescription className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-foreground">
                  {customerName}
                </span>
                <span>·</span>
                <span>{tanggal(order.date)}</span>
                {order.purchase_order_id !== null && (
                  <Badge variant="intercompany">
                    Intercompany
                    {order.intercompany_po_number
                      ? `: ${order.intercompany_po_number}`
                      : ""}
                  </Badge>
                )}
                {order.customer_purchase_order_id != null && (
                  <Badge variant="secondary">
                    PO Pelanggan:{" "}
                    {order.customer_po_number ??
                      resolvedCustomerPo?.po_number ??
                      `#${order.customer_purchase_order_id}`}
                  </Badge>
                )}
                {order.purchase_order_id === null &&
                  order.customer_purchase_order_id == null && (
                    <Badge variant="outline">SO Manual (Tanpa PO)</Badge>
                  )}
              </CardDescription>
            </div>
          </div>
          <CardAction data-screen-only>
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
                <Printer aria-hidden data-icon="inline-start" />
                Pratinjau PDF
              </TooltipTrigger>
              <TooltipContent>
                Cetak ringkasan Sales Order dengan kop PT
              </TooltipContent>
            </Tooltip>
            {canDeliver && (
              <Button size="sm" onClick={() => setDeliverOpen(true)}>
                <Truck aria-hidden data-icon="inline-start" />
                Catat Pengiriman (DO)
              </Button>
            )}
            {canIssueInvoice && (
              <Button size="sm" onClick={() => setInvoiceOpen(true)}>
                <Invoice aria-hidden data-icon="inline-start" />
                Terbitkan Invoice AR
              </Button>
            )}
            {canReturn && (
              <Button
                size="sm"
                variant="destructive-outline"
                onClick={() => setReturnOpen(true)}
              >
                <Undo aria-hidden data-icon="inline-start" />
                Retur Sebelum Invoice
              </Button>
            )}
            {canReceivePayment && (
              <Button size="sm" onClick={() => setReceiptOpen(true)}>
                <Wallet aria-hidden data-icon="inline-start" />
                Catat Pembayaran
              </Button>
            )}
          </CardAction>
        </CardHeader>

        <O2cLifecycleBar status={status} />

        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="surface-inset flex flex-col gap-1.5 p-4 text-sm sm:col-span-2">
            <p className="text-xs font-medium text-muted-foreground">
              Pelanggan &amp; referensi PO
            </p>
            <p className="font-semibold">{customerName}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>
                {order.purchase_order_id !== null
                  ? `Penjualan intercompany · Konversi dari PO ${order.intercompany_po_number ?? `#${order.purchase_order_id}`}`
                  : order.customer_purchase_order_id != null
                    ? `Konversi dari PO Pelanggan ${order.customer_po_number ?? resolvedCustomerPo?.po_number ?? `#${order.customer_purchase_order_id}`}${resolvedCustomerPo ? ` (PO ${tanggal(resolvedCustomerPo.date)}, kirim diminta ${tanggal(resolvedCustomerPo.requested_delivery_date)})` : order.customer_po_date ? ` (PO ${tanggal(order.customer_po_date)}${order.customer_po_requested_delivery_date ? `, kirim diminta ${tanggal(order.customer_po_requested_delivery_date)}` : ""})` : ""}`
                    : "SO Manual (Tanpa PO Pelanggan) · Penjualan pelanggan eksternal"}
              </span>
              {order.customer_purchase_order_id != null && onOpenCustomerPo && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  data-screen-only
                  className="h-auto p-0 text-xs font-semibold"
                  onClick={() =>
                    onOpenCustomerPo(order.customer_purchase_order_id!)
                  }
                >
                  Lihat PO Pelanggan
                  <ArrowUpRight aria-hidden className="size-3.5" />
                </Button>
              )}
            </div>
          </div>
          <div className="surface-inset flex flex-col gap-1 p-4 text-sm">
            <p className="text-xs font-medium text-muted-foreground">
              Pengiriman &amp; invoice
            </p>
            <dl className="grid gap-1 text-xs">
              <div>
                <dt className="inline text-muted-foreground">DO: </dt>
                <dd className="inline font-medium text-foreground">
                  {shipment
                    ? `${shipment.number} (${tanggal(shipment.date)})`
                    : "Menunggu"}
                </dd>
              </div>
              <div>
                <dt className="inline text-muted-foreground">AR: </dt>
                <dd className="inline font-medium text-foreground">
                  {invoice
                    ? `${invoice.number} (JT ${tanggal(invoice.due_date)})`
                    : salesReturn
                      ? `Diretur (${salesReturn.number})`
                      : "Menunggu"}
                </dd>
              </div>
            </dl>
          </div>
          <div className="surface-inset flex flex-col justify-between gap-1 p-4 text-sm tabular-nums">
            <p className="text-xs font-medium text-muted-foreground">
              Status piutang
            </p>
            <p className="text-base font-semibold text-primary">
              {invoice
                ? rupiah(centsToDecimal(remainingCents))
                : salesReturn
                  ? rupiah(0)
                  : rupiah(order.total_amount)}
            </p>
            <p className="text-xs text-muted-foreground">
              {invoice
                ? `Tertagih ${rupiah(invoice.paid_amount)} (${paidPct}%)`
                : salesReturn
                  ? "Ditutup lewat retur sebelum invoice"
                  : "Belum ditagihkan"}
            </p>
          </div>
        </CardContent>

        <CardContent flush>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Jumlah</TableHead>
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
              {orderLines.map((line) => {
                const itemInfo = itemById.get(line.item_id)
                return (
                  <TableRow key={line.id}>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">
                          {itemInfo
                            ? `${itemInfo.sku} - ${itemInfo.name}`
                            : `Item #${line.item_id}`}
                        </span>
                        {line.tax_reason && (
                          <span className="text-xs text-muted-foreground">
                            Penyesuaian PPN: {line.tax_reason}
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
            <p className="border-t border-hairline bg-elevated/60 px-(--card-padding) py-3 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                Catatan verifikasi SKU:
              </span>{" "}
              {POULTRY_EXEMPT_SKU_NOTE}
            </p>
          )}
        </CardContent>

        <CardFooter className="flex-wrap items-end justify-between gap-4">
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
              <dt className="text-xs text-muted-foreground">Total SO</dt>
              <dd className="font-heading text-lg leading-6 font-semibold tracking-tight text-primary tabular-nums">
                {rupiah(order.total_amount)}
              </dd>
            </div>
          </dl>
        </CardFooter>
      </Card>

      <Tabs
        data-screen-only
        defaultValue={invoice ? "billing" : "delivery"}
        className="gap-4"
      >
        <TabsList aria-label="Aktivitas Sales Order">
          <TabsTrigger value="delivery">
            Pengiriman &amp; Retur ({shipment ? 1 : 0})
          </TabsTrigger>
          <TabsTrigger value="billing">
            Invoice AR &amp; Pembayaran ({invoice ? 1 : 0})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="delivery" keepMounted>
          <Card>
            <CardHeader>
              <CardTitle>Pengiriman (DO) &amp; retur sebelum invoice</CardTitle>
              <CardDescription>
                Catat pengiriman sebelum penagihan, atau catat retur penuh
                sebelum invoice terbit.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {!shipment ? (
                <div className="surface-inset flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex flex-col gap-0.5 text-sm">
                    <p className="font-medium">Belum ada pengiriman tercatat</p>
                    <p className="text-xs text-muted-foreground">
                      Terbitkan Pengiriman (DO) bertanggal pada atau setelah{" "}
                      {tanggal(order.date)}.
                    </p>
                  </div>
                  {canDeliver && (
                    <Button size="sm" onClick={() => setDeliverOpen(true)}>
                      <Truck aria-hidden data-icon="inline-start" />
                      Catat Pengiriman (DO)
                    </Button>
                  )}
                </div>
              ) : (
                <div className="surface-subcard flex flex-col gap-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{shipment.number}</span>
                      <span className="text-sm text-muted-foreground">
                        Terkirim {tanggal(shipment.date)}
                      </span>
                      <StatusBadge
                        status={
                          salesReturn
                            ? "RETURNED"
                            : invoice
                              ? "INVOICED"
                              : "PENDING_INVOICE"
                        }
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canIssueInvoice && (
                        <Button size="sm" onClick={() => setInvoiceOpen(true)}>
                          <Invoice aria-hidden data-icon="inline-start" />
                          Terbitkan Invoice AR
                        </Button>
                      )}
                      {canReturn && (
                        <Button
                          size="sm"
                          variant="destructive-outline"
                          onClick={() => setReturnOpen(true)}
                        >
                          <Undo aria-hidden data-icon="inline-start" />
                          Catat Retur
                        </Button>
                      )}
                    </div>
                  </div>

                  {salesReturn && (
                    <div className="rounded-lg border-0 bg-destructive-surface p-3 text-sm ring-1 ring-destructive-border ring-inset">
                      <p className="font-semibold text-destructive-ink">
                        Retur {salesReturn.number} · {tanggal(salesReturn.date)}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Alasan: {salesReturn.reason}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="billing" keepMounted>
          <Card>
            <CardHeader>
              <CardTitle>Invoice AR &amp; penerimaan pembayaran</CardTitle>
              <CardDescription>
                Tagihan pelanggan, jatuh tempo, dan riwayat penerimaan
                pembayaran.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {salesReturn ? (
                <p className="text-sm text-muted-foreground">
                  Pengiriman ini sudah diretur ({salesReturn.number}) sebelum
                  penagihan, sehingga invoice AR tidak dapat diterbitkan.
                </p>
              ) : !shipment ? (
                <p className="text-sm text-muted-foreground">
                  Catat pengiriman (DO) terlebih dahulu sebelum menerbitkan
                  invoice AR.
                </p>
              ) : !invoice ? (
                <div className="surface-inset flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex flex-col gap-0.5 text-sm">
                    <p className="font-medium">Siap ditagihkan</p>
                    <p className="text-xs text-muted-foreground">
                      Pengiriman {shipment.number} menunggu penerbitan invoice
                      AR sebesar {rupiah(order.total_amount)}.
                    </p>
                  </div>
                  {canIssueInvoice && (
                    <Button size="sm" onClick={() => setInvoiceOpen(true)}>
                      <Invoice aria-hidden data-icon="inline-start" />
                      Terbitkan Invoice AR
                    </Button>
                  )}
                </div>
              ) : (
                <Card>
                  <CardHeader>
                    <div className="flex flex-col gap-1">
                      <CardTitle>{invoice.number}</CardTitle>
                      <CardDescription className="flex flex-wrap items-center gap-2">
                        <span>Terbit {tanggal(invoice.date)}</span>
                        {invoiceStatus === "PAID" ? (
                          <span className="text-xs text-muted-foreground tabular-nums">
                            · JT {tanggal(invoice.due_date)}
                          </span>
                        ) : (
                          <DueDateBadge
                            bucket={dueBucket(invoice.due_date)}
                            label={`Jatuh tempo ${tanggal(invoice.due_date)}`}
                          />
                        )}
                        {invoiceStatus && (
                          <StatusBadge status={invoiceStatus} />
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
                            <> · {tanggal(invoice.tax_invoice_date)}</>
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
                              pdfPath: `/sales-invoices/${invoice.id}/pdf`,
                              title: "Invoice Penjualan",
                              number: invoice.number,
                              issuer: unitInfo?.name,
                              logo: documentLogo,
                              details: [
                                ["Pelanggan", customerName],
                                ["SO", order.number],
                                ["Tanggal", tanggal(invoice.date)],
                                ["Jatuh tempo", tanggal(invoice.due_date)],
                              ],
                              columns: ["Barang", "Kode pajak", "DPP", "PPN"],
                              rows: invoice.tax_lines?.length
                                ? invoice.tax_lines.map((line) => [
                                    itemById.get(line.item_id)?.name ??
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
                                ["Total invoice", rupiah(invoice.total_amount)],
                                ["Dibayar", rupiah(invoice.paid_amount)],
                                ["Sisa", rupiah(centsToDecimal(remainingCents))],
                              ],
                            })
                            printDialog.current?.showModal()
                          }}
                        >
                          <Printer aria-hidden data-icon="inline-start" />
                          Pratinjau PDF
                        </Button>
                        {canReceivePayment && (
                          <Button size="sm" onClick={() => setReceiptOpen(true)}>
                            <Wallet aria-hidden data-icon="inline-start" />
                            Catat Pembayaran
                          </Button>
                        )}
                      </div>
                    </CardAction>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    {(invoice.dpp !== null && invoice.dpp !== undefined) ||
                    (invoice.tax_amount !== null &&
                      invoice.tax_amount !== undefined) ? (
                      <dl className="surface-inset grid grid-cols-2 gap-3 px-4 py-3 text-xs tabular-nums sm:grid-cols-3">
                        <div>
                          <dt className="text-muted-foreground">DPP</dt>
                          <dd className="font-semibold text-foreground">
                            {rupiah(invoice.dpp)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">
                            PPN Keluaran
                          </dt>
                          <dd className="font-semibold text-foreground">
                            {rupiah(invoice.tax_amount)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Masa pajak</dt>
                          <dd className="font-medium text-foreground">
                            {formatPeriod(
                              invoice.tax_invoice_date ?? invoice.date
                            )}
                          </dd>
                        </div>
                      </dl>
                    ) : null}
                    {invoice.tax_lines && invoice.tax_lines.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        <p className="text-xs font-medium text-muted-foreground">
                          Rincian PPN per baris
                        </p>
                        <div className="flex flex-col gap-1">
                          {invoice.tax_lines.map((taxLine, idx) => {
                            const itemInfo = itemById.get(taxLine.item_id)
                            return (
                              <div
                                key={`${taxLine.item_id}-${idx}`}
                                className="surface-inset flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium">
                                    {itemInfo
                                      ? `${itemInfo.sku} - ${itemInfo.name}`
                                      : `Item #${taxLine.item_id}`}
                                  </span>
                                  <VatBadge code={taxLine.tax_code} compact />
                                  {taxLine.tax_reason && (
                                    <span className="text-muted-foreground">
                                      · {taxLine.tax_reason}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-3 text-muted-foreground tabular-nums">
                                  <span>DPP {rupiah(taxLine.dpp)}</span>
                                  <span className="font-medium text-foreground">
                                    PPN {rupiah(taxLine.tax_amount)}
                                  </span>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}
                    <div className="flex flex-col gap-2">
                      <dl className="grid grid-cols-1 gap-3 tabular-nums sm:grid-cols-3">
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
                            Tertagih ({paidPct}%)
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
                        aria-label={`Progres penagihan invoice AR ${invoice.number}`}
                      />
                    </div>

                    <div className="flex flex-col gap-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        Penerimaan pembayaran ({receipts.length})
                      </p>
                      {receipts.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          Belum ada penerimaan pembayaran yang tercatat.
                        </p>
                      ) : (
                        receipts.map((receipt) => (
                          <div
                            key={receipt.id}
                            className="surface-inset flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">
                                {receipt.number}
                              </span>
                              <span className="text-muted-foreground">
                                {tanggal(receipt.date)}
                              </span>
                            </div>
                            <span className="font-semibold tabular-nums">
                              {rupiah(receipt.amount)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <CreateDeliveryDialog
        unit={unit}
        open={deliverOpen}
        onOpenChange={setDeliverOpen}
        presetOrder={order}
        customerName={() => customerName}
      />
      <CreateReturnDialog
        unit={unit}
        open={returnOpen}
        onOpenChange={setReturnOpen}
        presetShipment={shipment}
        shipmentLabel={() => `${order.number} · ${customerName}`}
      />
      <CreateSalesInvoiceDialog
        unit={unit}
        open={invoiceOpen}
        onOpenChange={setInvoiceOpen}
        presetShipment={shipment}
        shipmentLabel={() => `${order.number} · ${customerName}`}
      />
      <CreatePaymentReceiptDialog
        unit={unit}
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        presetInvoice={invoice}
        invoiceLabel={() => `${order.number} · ${customerName}`}
      />
    </div>
  )
}
