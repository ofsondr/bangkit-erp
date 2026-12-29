import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { differenceInCalendarDays } from "date-fns"
import {
  ArrowUpRight,
  CalendarDays,
  Copy,
  DollarCircle,
  ListCheck,
  Refresh,
  Wallet,
} from "reicon-react"
import { toast } from "sonner"
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { DataTable } from "@/components/layout/DataTable"
import { EmptyState, ErrorMessage } from "@/components/layout/feedback"
import { StatusBadge } from "@/components/layout/StatusBadge"
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { parseIsoDate, rupiah, tanggal, today } from "@/utils/format"
import { CreatePaymentReceiptDialog } from "./O2cDialogs"
import {
  type ArAgingBuckets,
  canOperateArFinance,
  centsToDecimal,
  invoicePaymentStatus,
  invoiceRemainingCents,
  type SalesInvoice,
  toCents,
  useArAging,
  useO2cLookups,
} from "./queries"

const arBuckets: {
  key: keyof ArAgingBuckets
  label: string
  shortLabel: string
  barColor: string
  chartColor: string
  badgeVariant: "success" | "warning" | "destructive"
}[] = [
  {
    key: "current",
    label: "Current (Not due)",
    shortLabel: "Current",
    barColor: "bg-aging-later",
    chartColor: "var(--color-aging-later)",
    badgeVariant: "success",
  },
  {
    key: "days_1_30",
    label: "1Ã¢â‚¬â€œ30 days overdue",
    shortLabel: "1Ã¢â‚¬â€œ30d",
    barColor: "bg-aging-soon",
    chartColor: "var(--color-aging-soon)",
    badgeVariant: "warning",
  },
  {
    key: "days_31_60",
    label: "31Ã¢â‚¬â€œ60 days overdue",
    shortLabel: "31Ã¢â‚¬â€œ60d",
    barColor: "bg-aging-future",
    chartColor: "var(--color-intercompany)",
    badgeVariant: "warning",
  },
  {
    key: "over_60",
    label: "Over 60 days",
    shortLabel: ">60d",
    barColor: "bg-aging-overdue",
    chartColor: "var(--color-aging-overdue)",
    badgeVariant: "destructive",
  },
]

const agingChartConfig = {
  amount: {
    label: "Outstanding AR",
    color: "var(--color-primary)",
  },
} satisfies ChartConfig

function shortRupiah(value: number) {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`
  if (value >= 1_000_000) return `${Math.round(value / 1_000_000)}M`
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`
  return String(value)
}

function arBucketForDueDate(
  dueDate: string | null | undefined,
  asOf: string | null | undefined
) {
  const parsedDue = parseIsoDate(dueDate)
  const parsedAsOf = parseIsoDate(asOf)
  if (!parsedDue || !parsedAsOf) return arBuckets[0]
  const days = differenceInCalendarDays(parsedDue, parsedAsOf)
  if (days >= 0) return arBuckets[0]
  if (days >= -30) return arBuckets[1]
  if (days >= -60) return arBuckets[2]
  return arBuckets[3]
}

export function ArAgingPage({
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
  const [receiptTarget, setReceiptTarget] = useState<SalesInvoice | null>(null)
  const aging = useArAging(unit)
  const lookups = useO2cLookups(unit)
  const canFinance = canOperateArFinance(role)

  const asOf = aging.data?.as_of ?? today()
  const bucketCents = useMemo(
    () =>
      arBuckets.map((bucket) =>
        aging.data?.data ? toCents(aging.data.data[bucket.key]) : 0n
      ),
    [aging.data]
  )
  const totalCents = useMemo(
    () => bucketCents.reduce((sum, amount) => sum + amount, 0n),
    [bucketCents]
  )

  const openInvoices = useMemo(
    () =>
      [...lookups.openInvoices].sort((a, b) =>
        (a.due_date ?? "").localeCompare(b.due_date ?? "")
      ),
    [lookups.openInvoices]
  )

  const chartData = useMemo(
    () =>
      arBuckets.map((bucket) => ({
        label: bucket.shortLabel,
        amount: Number(aging.data?.data?.[bucket.key] ?? 0),
        color: bucket.chartColor,
      })),
    [aging.data]
  )

  function invoiceLabel(invoice: SalesInvoice) {
    const order = lookups.orderForInvoice(invoice)
    if (!order) return `DO #${invoice.shipment_id}`
    return `${order.number} Ã‚Â· ${lookups.customerName(order.customer_id)}`
  }

  async function copyWhatsAppSummary() {
    if (!aging.data) return
    try {
      const scope = unitInfo
        ? `${unitInfo.code} - ${unitInfo.name}`
        : "Active PT"
      const lines = [
        `*Ringkasan Piutang (AR Aging)*`,
        `PT: ${scope}`,
        `Per tanggal: ${tanggal(asOf)}`,
        `Total Outstanding: *${rupiah(centsToDecimal(totalCents))}*`,
        ``,
        `Ã¢â‚¬Â¢ Current (Belum JT): *${rupiah(aging.data.data.current)}*`,
        `Ã¢â‚¬Â¢ 1-30 Hari Overdue: *${rupiah(aging.data.data.days_1_30)}*`,
        `Ã¢â‚¬Â¢ 31-60 Hari Overdue: *${rupiah(aging.data.data.days_31_60)}*`,
        `Ã¢â‚¬Â¢ >60 Hari Overdue: *${rupiah(aging.data.data.over_60)}*`,
      ]
      if (openInvoices.length > 0) {
        lines.push(``, `*Tagihan AR Terbuka (${openInvoices.length}):*`)
        for (const inv of openInvoices.slice(0, 10)) {
          const order = lookups.orderForInvoice(inv)
          const cust = order
            ? lookups.customerName(order.customer_id)
            : `DO #${inv.shipment_id}`
          const bucket = arBucketForDueDate(inv.due_date, asOf)
          lines.push(
            `- [${bucket.shortLabel.toUpperCase()}] ${cust} (${inv.number}) Ã‚Â· JT ${tanggal(inv.due_date)} Ã‚Â· *${rupiah(centsToDecimal(invoiceRemainingCents(inv)))}*`
          )
        }
      }
      await navigator.clipboard.writeText(lines.join("\n"))
      toast.success("Ringkasan AR Aging disalin ke clipboard")
    } catch {
      toast.error("Gagal menyalin ringkasan ke clipboard")
    }
  }

  const columns: ColumnDef<SalesInvoice>[] = [
    {
      accessorKey: "number",
      header: "AR Invoice / SO",
      cell: ({ row }) => {
        const order = lookups.orderForInvoice(row.original)
        return (
          <div className="flex flex-col">
            <span className="font-semibold">{row.original.number}</span>
            <span className="text-xs text-muted-foreground">
              {order?.number ?? `DO #${row.original.shipment_id}`}
            </span>
          </div>
        )
      },
    },
    {
      id: "customer",
      header: "Customer",
      cell: ({ row }) => {
        const order = lookups.orderForInvoice(row.original)
        return order ? lookups.customerName(order.customer_id) : "-"
      },
    },
    {
      accessorKey: "due_date",
      header: "Due date",
      cell: ({ row }) => {
        const bucket = arBucketForDueDate(row.original.due_date, asOf)
        return (
          <Badge variant={bucket.badgeVariant}>
            {tanggal(row.original.due_date)}
          </Badge>
        )
      },
    },
    {
      id: "bucket",
      header: "Aging bucket",
      cell: ({ row }) => {
        const bucket = arBucketForDueDate(row.original.due_date, asOf)
        return <span className="text-xs text-muted-foreground">{bucket.label}</span>
      },
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <StatusBadge status={invoicePaymentStatus(row.original)} />
      ),
    },
    {
      id: "remaining",
      header: () => <div className="text-right">Outstanding balance</div>,
      cell: ({ row }) => (
        <div className="text-right font-semibold tabular-nums">
          {rupiah(centsToDecimal(invoiceRemainingCents(row.original)))}
        </div>
      ),
    },
    {
      id: "actions",
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const order = lookups.orderForInvoice(row.original)
        return (
          <div className="flex flex-wrap justify-end gap-2">
            {canFinance && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setReceiptTarget(row.original)}
              >
                <Wallet aria-hidden data-icon="inline-start" />
                Receipt
              </Button>
            )}
            {order && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenSalesOrder(order.id)}
              >
                SO <ArrowUpRight aria-hidden data-icon="inline-end" />
              </Button>
            )}
          </div>
        )
      },
    },
  ]

  const isRefreshing =
    aging.isFetching || lookups.queries.invoices.isFetching

  return (
    <div className="flex flex-col gap-5">
      <ErrorMessage error={aging.error ?? lookups.queries.invoices.error} />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge variant="secondary">
              {unitInfo ? unitInfo.code : "PT"}
            </Badge>
            <span className="font-medium">
              {unitInfo ? unitInfo.name : "Active business unit"}
            </span>
            <span className="text-muted-foreground">Ã‚Â·</span>
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <CalendarDays aria-hidden className="size-3.5" />
              As of {tanggal(asOf)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!aging.data}
                    onClick={() => void copyWhatsAppSummary()}
                  />
                }
              >
                <Copy aria-hidden data-icon="inline-start" />
                Copy WA
              </TooltipTrigger>
              <TooltipContent>
                Copy active PT AR Aging summary for WhatsApp
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Refresh AR aging"
                    disabled={isRefreshing}
                    onClick={() => {
                      void aging.refetch()
                      void lookups.queries.invoices.refetch()
                    }}
                  />
                }
              >
                <Refresh
                  aria-hidden
                  className={cn(isRefreshing && "animate-spin")}
                />
              </TooltipTrigger>
              <TooltipContent>Refresh AR aging</TooltipContent>
            </Tooltip>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Total outstanding AR</CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <DollarCircle aria-hidden className="size-4" />
                {unitInfo ? `${unitInfo.code} - ${unitInfo.name}` : "Active PT"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays aria-hidden className="size-4" />
                {tanggal(asOf)}
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {aging.isPending ? (
              <Skeleton className="h-10 w-2/3" />
            ) : (
              <p className="text-3xl font-semibold tracking-tight break-words text-primary tabular-nums sm:text-4xl">
                {aging.data ? rupiah(centsToDecimal(totalCents)) : "-"}
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              {openInvoices.length.toLocaleString("en-US")} open AR{" "}
              {openInvoices.length === 1 ? "invoice" : "invoices"} Ã‚Â· Switch
              Active PT above to view another entity
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>AR aging breakdown</CardTitle>
            <CardDescription>
              Unpaid customer receivables grouped by overdue bucket
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div
              className="flex h-2.5 overflow-hidden rounded-md bg-muted"
              aria-hidden
            >
              {totalCents > 0n &&
                arBuckets.map((bucket, index) => (
                  <span
                    key={bucket.key}
                    className={cn(
                      bucket.barColor,
                      "transition-all duration-300"
                    )}
                    style={{
                      width: `${Number(((bucketCents[index] ?? 0n) * 10000n) / totalCents) / 100}%`,
                    }}
                  />
                ))}
            </div>
            <dl className="grid grid-cols-2 gap-3 2xl:grid-cols-4">
              {arBuckets.map((bucket, index) => {
                const amount = aging.data?.data?.[bucket.key]
                const share =
                  totalCents > 0n
                    ? Math.round(
                        Number(
                          ((bucketCents[index] ?? 0n) * 1000n) / totalCents
                        ) / 10
                      )
                    : 0
                return (
                  <div
                    key={bucket.key}
                    className="flex min-w-0 flex-col gap-1.5 rounded-md border border-border bg-muted/30 p-3"
                  >
                    <dt>
                      <Badge variant={bucket.badgeVariant}>
                        {bucket.shortLabel}
                      </Badge>
                    </dt>
                    <dd className="text-sm font-semibold break-words tabular-nums">
                      {aging.isPending ? (
                        <Skeleton className="h-4 w-24" />
                      ) : amount !== undefined ? (
                        rupiah(amount)
                      ) : (
                        "-"
                      )}
                    </dd>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {amount !== undefined ? `${share}% of total` : ""}
                    </span>
                  </div>
                )
              })}
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Receivables by aging bucket</CardTitle>
          <CardDescription>
            {unitInfo ? `${unitInfo.code} - ${unitInfo.name}` : "Active PT"} Ã‚Â·
            As of {tanggal(asOf)}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {aging.isPending ? (
            <Skeleton className="h-52 w-full" />
          ) : (
            <ChartContainer config={agingChartConfig} className="h-52 w-full">
              <BarChart data={chartData} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={56}
                  tickFormatter={(v: number) => shortRupiah(v)}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(value) => rupiah(Number(value))}
                    />
                  }
                />
                <Bar dataKey="amount" maxBarSize={64} radius={[6, 6, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.label} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Open AR invoices</CardTitle>
          <CardDescription>
            Unpaid and partially paid customer invoices sorted by due date Ã‚Â·
            Click any row to open the Sales Order
          </CardDescription>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={openInvoices}
            columns={columns}
            loading={lookups.queries.invoices.isPending}
            onRowClick={(row) => {
              const order = lookups.orderForInvoice(row)
              if (order) onOpenSalesOrder(order.id)
            }}
          />
          {!lookups.queries.invoices.isPending && openInvoices.length === 0 && (
            <EmptyState
              icon={ListCheck}
              title="No open AR invoices"
              description="Unpaid or partially paid customer invoices for the active PT will appear here."
            />
          )}
        </CardContent>
      </Card>

      <CreatePaymentReceiptDialog
        unit={unit}
        open={Boolean(receiptTarget)}
        onOpenChange={(open) => {
          if (!open) setReceiptTarget(null)
        }}
        presetInvoice={receiptTarget}
        invoiceLabel={invoiceLabel}
      />
    </div>
  )
}
