import { useMemo, useState } from "react"
import documentLogo from "@/assets/bangkit-chicken.svg"
import { differenceInCalendarDays } from "date-fns"
import {
  AlertTriangle,
  Check,
  Invoice,
  Printer,
  Truck,
  Undo,
  Wallet,
} from "reicon-react"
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
import { useMasterData } from "@/features/master-data/queries"
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import {
  parseIsoDate,
  rupiah,
  tanggal,
  today,
  unitLabel,
} from "@/utils/format"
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
  invoicePaymentStatus,
  invoiceRemainingCents,
  type SalesInvoice,
  type SalesOrderDetail as SalesOrderDetailType,
  type SalesOrderStatus,
  type SalesReturn,
  type Shipment,
  type PaymentReceipt,
  toCents,
} from "./queries"

const lifecycleSteps = [
  { key: "OPEN", label: "Sales Order" },
  { key: "DELIVERED", label: "Delivered (DO)" },
  { key: "INVOICED", label: "AR Invoice" },
  { key: "PAID", label: "Paid" },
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
      aria-label="Order to Cash lifecycle"
      className="grid grid-cols-2 gap-2 border-b bg-muted/25 px-(--card-padding) py-3 sm:grid-cols-4"
    >
      {lifecycleSteps.map((step, index) => {
        const done = index < mappedIndex || status === "PAID"
        const current = index === mappedIndex && status !== "PAID"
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

export function SalesOrderDetail({
  unit,
  unitInfo,
  role,
  order,
  customerName,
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
  shipment?: Shipment
  salesReturn?: SalesReturn
  invoice?: SalesInvoice
  receipts: PaymentReceipt[]
  status: SalesOrderStatus
}) {
  const master = useMasterData(unit, true)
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

  const canDeliver = canSales && !shipment
  const canReturn = canSales && Boolean(shipment) && !salesReturn && !invoice
  const canIssueInvoice =
    canFinance && Boolean(shipment) && !salesReturn && !invoice
  const canReceivePayment =
    canFinance && Boolean(invoice) && remainingCents > 0n

  return (
    <div className="flex flex-col gap-5">
      {salesReturn && (
        <Alert variant="destructive">
          <AlertTriangle aria-hidden />
          <AlertTitle>
            Delivery returned before invoicing ({salesReturn.number})
          </AlertTitle>
          <AlertDescription>
            Returned on {tanggal(salesReturn.date)} ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â {salesReturn.reason}. AR
            invoicing is permanently disabled for this delivery.
          </AlertDescription>
        </Alert>
      )}

      <Card className="print:overflow-visible">
        <CardHeader>
          <div className="flex items-start gap-3.5">
            <img
              className="size-12 shrink-0 rounded-lg border border-border bg-white object-contain p-1.5 print:size-14 print:border-0 print:p-0"
              src={documentLogo}
              alt={unitInfo?.name ?? "Bangkit Corp"}
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                Sales Order
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-lg">
                  {unitInfo ? unitInfo.name : order.number}
                </CardTitle>
                {unitInfo && (
                  <Badge variant="secondary">
                    {unitInfo.code}
                  </Badge>
                )}
              </div>
              <CardDescription className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">
                  {order.number}
                </span>
                <span>Ãƒâ€šÃ‚Â·</span>
                <span>{tanggal(order.date)}</span>
                <StatusBadge status={status} />
                {order.purchase_order_id !== null && (
                  <Badge variant="intercompany">Intercompany</Badge>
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
                    onClick={() => window.print()}
                  />
                }
              >
                <Printer aria-hidden data-icon="inline-start" />
                Print PDF
              </TooltipTrigger>
              <TooltipContent>
                Print Sales Order summary with PT header
              </TooltipContent>
            </Tooltip>
            {canDeliver && (
              <Button size="sm" onClick={() => setDeliverOpen(true)}>
                <Truck aria-hidden data-icon="inline-start" />
                Record delivery (DO)
              </Button>
            )}
            {canIssueInvoice && (
              <Button size="sm" onClick={() => setInvoiceOpen(true)}>
                <Invoice aria-hidden data-icon="inline-start" />
                Issue AR invoice
              </Button>
            )}
            {canReturn && (
              <Button
                size="sm"
                variant="destructive-outline"
                onClick={() => setReturnOpen(true)}
              >
                <Undo aria-hidden data-icon="inline-start" />
                Return before invoice
              </Button>
            )}
            {canReceivePayment && (
              <Button size="sm" onClick={() => setReceiptOpen(true)}>
                <Wallet aria-hidden data-icon="inline-start" />
                Record receipt
              </Button>
            )}
          </CardAction>
        </CardHeader>

        <O2cLifecycleBar status={status} />

        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1 rounded-lg border bg-muted/25 p-3.5 text-sm sm:col-span-2">
            <p className="text-xs font-medium text-muted-foreground">
              Customer &amp; channel
            </p>
            <p className="font-semibold">{customerName}</p>
            <p className="text-xs text-muted-foreground">
              {order.purchase_order_id !== null
                ? `Intercompany sale Ãƒâ€šÃ‚Â· Converted from PO #${order.purchase_order_id}`
                : "External customer sale"}
            </p>
          </div>
          <div className="flex flex-col gap-1 rounded-lg border bg-muted/25 p-3.5 text-sm">
            <p className="text-xs font-medium text-muted-foreground">
              Delivery &amp; invoice
            </p>
            <dl className="grid gap-1 text-xs">
              <div>
                <dt className="inline text-muted-foreground">DO: </dt>
                <dd className="inline font-medium text-foreground">
                  {shipment
                    ? `${shipment.number} (${tanggal(shipment.date)})`
                    : "Pending"}
                </dd>
              </div>
              <div>
                <dt className="inline text-muted-foreground">AR: </dt>
                <dd className="inline font-medium text-foreground">
                  {invoice
                    ? `${invoice.number} (Due ${tanggal(invoice.due_date)})`
                    : salesReturn
                      ? `Returned (${salesReturn.number})`
                      : "Pending"}
                </dd>
              </div>
            </dl>
          </div>
          <div className="flex flex-col justify-between gap-1 rounded-lg border bg-muted/25 p-3.5 text-sm tabular-nums">
            <p className="text-xs font-medium text-muted-foreground">
              Receivable status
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
                ? `Collected ${rupiah(invoice.paid_amount)} (${paidPct}%)`
                : salesReturn
                  ? "Closed via pre-invoice return"
                  : "Not yet billed"}
            </p>
          </div>
        </CardContent>

        <CardContent flush>
          <Table>
            <TableHeader className="bg-muted/65">
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Quantity</TableHead>
                <TableHead className="text-right">Unit price</TableHead>
                <TableHead className="text-right">Subtotal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(Array.isArray(order.items) ? order.items : []).map((line) => {
                const itemInfo = itemById.get(line.item_id)
                return (
                  <TableRow key={line.id}>
                    <TableCell className="font-medium">
                      {itemInfo
                        ? `${itemInfo.sku} - ${itemInfo.name}`
                        : `Item #${line.item_id}`}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {line.qty} {unitLabel(line.uom)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {rupiah(line.unit_price)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {rupiah(line.subtotal)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>

        <CardFooter className="flex-wrap items-end justify-between gap-4">
          <dl className="flex flex-wrap gap-x-8 gap-y-2 tabular-nums">
            <div>
              <dt className="text-xs text-muted-foreground">Subtotal</dt>
              <dd className="text-sm font-medium">
                {rupiah(centsToDecimal(subtotalCents))}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Tax</dt>
              <dd className="text-sm font-medium">
                {rupiah(centsToDecimal(taxCents))}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Total SO</dt>
              <dd className="text-lg font-semibold text-primary">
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
        <TabsList aria-label="Sales order activity">
          <TabsTrigger value="delivery">
            Delivery &amp; return ({shipment ? 1 : 0})
          </TabsTrigger>
          <TabsTrigger value="billing">
            AR Invoice &amp; receipts ({invoice ? 1 : 0})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="delivery" keepMounted>
          <Card>
            <CardHeader>
              <CardTitle>Delivery (DO) &amp; pre-invoice return</CardTitle>
              <CardDescription>
                Deliver the Sales Order before issuing an AR invoice, or record
                a full return prior to invoicing.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {!shipment ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/25 p-4">
                  <div className="flex flex-col gap-0.5 text-sm">
                    <p className="font-medium">No delivery recorded yet</p>
                    <p className="text-xs text-muted-foreground">
                      Issue a Delivery Order (DO) dated on or after{" "}
                      {tanggal(order.date)}.
                    </p>
                  </div>
                  {canDeliver && (
                    <Button size="sm" onClick={() => setDeliverOpen(true)}>
                      <Truck aria-hidden data-icon="inline-start" />
                      Record delivery (DO)
                    </Button>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{shipment.number}</span>
                      <span className="text-sm text-muted-foreground">
                        Delivered {tanggal(shipment.date)}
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
                          Issue AR invoice
                        </Button>
                      )}
                      {canReturn && (
                        <Button
                          size="sm"
                          variant="destructive-outline"
                          onClick={() => setReturnOpen(true)}
                        >
                          <Undo aria-hidden data-icon="inline-start" />
                          Record return
                        </Button>
                      )}
                    </div>
                  </div>

                  {salesReturn && (
                    <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm">
                      <p className="font-semibold text-destructive-ink">
                        Return {salesReturn.number} Ãƒâ€šÃ‚Â·{" "}
                        {tanggal(salesReturn.date)}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Reason: {salesReturn.reason}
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
              <CardTitle>AR Invoice &amp; payment receipts</CardTitle>
              <CardDescription>
                Customer billing, due date status, and incoming payment
                receipts.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {salesReturn ? (
                <p className="text-sm text-muted-foreground">
                  This delivery was returned ({salesReturn.number}) before
                  invoicing, so no AR invoice can be created.
                </p>
              ) : !shipment ? (
                <p className="text-sm text-muted-foreground">
                  Record a delivery (DO) first before issuing an AR invoice.
                </p>
              ) : !invoice ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/25 p-4">
                  <div className="flex flex-col gap-0.5 text-sm">
                    <p className="font-medium">Ready to invoice</p>
                    <p className="text-xs text-muted-foreground">
                      Delivery {shipment.number} is awaiting an AR invoice for{" "}
                      {rupiah(order.total_amount)}.
                    </p>
                  </div>
                  {canIssueInvoice && (
                    <Button size="sm" onClick={() => setInvoiceOpen(true)}>
                      <Invoice aria-hidden data-icon="inline-start" />
                      Issue AR invoice
                    </Button>
                  )}
                </div>
              ) : (
                <Card>
                  <CardHeader>
                    <div className="flex flex-col gap-1">
                      <CardTitle>{invoice.number}</CardTitle>
                      <CardDescription className="flex flex-wrap items-center gap-2">
                        <span>Issued {tanggal(invoice.date)}</span>
                        <DueDateBadge
                          bucket={
                            invoiceStatus === "PAID"
                              ? 2
                              : dueBucket(invoice.due_date)
                          }
                          label={`Due ${tanggal(invoice.due_date)}`}
                        />
                        {invoiceStatus && (
                          <StatusBadge status={invoiceStatus} />
                        )}
                      </CardDescription>
                    </div>
                    {canReceivePayment && (
                      <CardAction>
                        <Button size="sm" onClick={() => setReceiptOpen(true)}>
                          <Wallet aria-hidden data-icon="inline-start" />
                          Record receipt
                        </Button>
                      </CardAction>
                    )}
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <div className="flex flex-col gap-2">
                      <dl className="grid grid-cols-1 gap-3 tabular-nums sm:grid-cols-3">
                        <div>
                          <dt className="text-xs text-muted-foreground">
                            Invoiced
                          </dt>
                          <dd className="font-semibold">
                            {rupiah(invoice.total_amount)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">
                            Collected ({paidPct}%)
                          </dt>
                          <dd className="font-semibold">
                            {rupiah(invoice.paid_amount)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">
                            Remaining
                          </dt>
                          <dd className="font-semibold text-primary">
                            {rupiah(centsToDecimal(remainingCents))}
                          </dd>
                        </div>
                      </dl>
                      <Progress
                        value={paidPct}
                        aria-label={`AR Invoice ${invoice.number} collection progress`}
                      />
                    </div>

                    <div className="flex flex-col gap-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        Payment receipts ({receipts.length})
                      </p>
                      {receipts.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          No payment receipts recorded yet.
                        </p>
                      ) : (
                        receipts.map((receipt) => (
                          <div
                            key={receipt.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/20 px-3 py-2 text-sm"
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
        shipmentLabel={() => `${order.number} Ãƒâ€šÃ‚Â· ${customerName}`}
      />
      <CreateSalesInvoiceDialog
        unit={unit}
        open={invoiceOpen}
        onOpenChange={setInvoiceOpen}
        presetShipment={shipment}
        shipmentLabel={() => `${order.number} Ãƒâ€šÃ‚Â· ${customerName}`}
      />
      <CreatePaymentReceiptDialog
        unit={unit}
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        presetInvoice={invoice}
        invoiceLabel={() => `${order.number} Ãƒâ€šÃ‚Â· ${customerName}`}
      />
    </div>
  )
}
