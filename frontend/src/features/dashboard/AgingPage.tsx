import { useState } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import {
  ArrowUpRight,
  CalendarDays,
  Copy,
  DollarCircle,
  Download,
  ListCheck,
  Refresh,
} from "reicon-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardFooter,
  CardTitle,
} from "@/components/ui/card"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { OptionSelect } from "@/components/layout/OptionSelect"
import { InfoTooltip } from "@/components/layout/PageGuide"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { DataTable } from "@/components/layout/DataTable"
import { DueDateBadge } from "@/components/layout/StatusBadge"
import {
  EmptyState,
  ErrorMessage,
  Pagination,
} from "@/components/layout/feedback"
import { downloadBlob, errorMessage, getData } from "@/lib/api"
import { type BusinessUnit, type Role, hasFullAccess } from "@/lib/session"
import { cn } from "@/lib/utils"
import { rupiah, tanggal, today } from "@/utils/format"
import type { List } from "@/features/p2p/queries"
import { ExecutiveCharts } from "./ExecutiveCharts"
import { PendingApprovalsWidget } from "./PendingApprovalsWidget"

type AgingInvoice = {
  id: number
  business_unit_id: number
  purchase_order_id: number
  invoice_number: string
  po_number: string
  vendor_name: string
  business_unit_name: string
  business_unit_code?: string
  due_date: string
  balance: string
  bucket: number
}

type AgingResponse = List<AgingInvoice> & {
  buckets: string[]
  meta: { total: number }
}

const buckets = [
  { label: "Overdue", color: "bg-aging-overdue" },
  { label: "Due in 0-7 days", color: "bg-aging-soon" },
  { label: "Due in 8-14 days", color: "bg-aging-later" },
  { label: "Due in more than 14 days", color: "bg-aging-future" },
]

function toCents(amount: string | number | null | undefined) {
  if (amount === null || amount === undefined || amount === "") return 0n
  const normalized =
    typeof amount === "number" ? amount.toFixed(2) : String(amount).trim()
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return 0n
  const [whole, fraction = ""] = normalized.split(".")
  return BigInt(whole || "0") * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2))
}

export function AgingPage({
  units,
  role,
  onOpenOrder,
}: {
  units: BusinessUnit[]
  role: Role
  onOpenOrder: (unitId: number, orderId: number) => void
}) {
  const [flow, setFlow] = useState<"external" | "intercompany">("external")
  const [unit, setUnit] = useState("")
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: ["aging", flow, unit, page],
    queryFn: ({ signal }) =>
      getData<AgingResponse>("/dashboard/ap-aging", signal, {
        flow,
        business_unit_id: unit || undefined,
        page,
      }),
  })
  const exportCsv = useMutation({
    mutationFn: () =>
      downloadBlob(
        "/dashboard/ap-aging/export",
        `ap-aging-${flow}-${today()}.csv`,
        {
          flow,
          business_unit_id: unit || undefined,
        }
      ),
    onSuccess: () => toast.success("AP Aging exported to CSV"),
    onError: (error) => toast.error(errorMessage(error)),
  })

  const balances = query.data?.buckets
  const cents = balances?.map(toCents) ?? []
  const total = cents.reduce((sum, amount) => sum + amount, 0n)
  const totalDecimal = `${total / 100n}.${String(total % 100n).padStart(2, "0")}`
  const scope =
    units.find((entry) => String(entry.id) === unit)?.name ??
    "All business units"

  async function copyWhatsAppSummary() {
    try {
      const response = await getData<AgingResponse>("/dashboard/ap-aging", undefined, {
        flow: "external",
        business_unit_id: unit || undefined,
        page: 1,
      })
      const overdue = response.buckets[0] ?? "0.00"
      const dueSoon = response.buckets[1] ?? "0.00"
      const urgentInvoices = response.data
        .filter((row) => row.bucket <= 1)
        .slice(0, 10)

      const lines = [
        `*Ringkasan Jatuh Tempo AP (Real Cash Out)*`,
        `Tanggal: ${tanggal(today())}`,
        `Cakupan: ${scope}`,
        ``,
        `Ã¢â‚¬Â¢ Overdue: *${rupiah(overdue)}*`,
        `Ã¢â‚¬Â¢ Jatuh Tempo 0-7 Hari: *${rupiah(dueSoon)}*`,
      ]

      if (urgentInvoices.length > 0) {
        lines.push(``, `*Daftar Tagihan Mendesak:*`)
        for (const inv of urgentInvoices) {
          const tag = inv.bucket === 0 ? "OVERDUE" : "DUE <=7H"
          lines.push(
            `- [${tag}] ${inv.business_unit_code ?? inv.business_unit_name} | ${inv.vendor_name} (${inv.invoice_number}) Ã‚Â· JT ${tanggal(inv.due_date)} Ã‚Â· *${rupiah(inv.balance)}*`
          )
        }
      }

      await navigator.clipboard.writeText(lines.join("\n"))
      toast.success("Ringkasan WhatsApp disalin ke clipboard")
    } catch {
      toast.error("Gagal menyalin ringkasan ke clipboard")
    }
  }

  const columns: ColumnDef<AgingInvoice>[] = [
    {
      accessorKey: "invoice_number",
      header: "Invoice / PO",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-semibold">{row.original.invoice_number}</span>
          <span className="text-xs text-muted-foreground">
            {row.original.po_number}
          </span>
        </div>
      ),
    },
    { accessorKey: "vendor_name", header: "Vendor" },
    { accessorKey: "business_unit_name", header: "PT" },
    {
      id: "date",
      header: "Due date",
      cell: ({ row }) => (
        <DueDateBadge
          bucket={row.original.bucket}
          label={tanggal(row.original.due_date)}
        />
      ),
    },
    {
      id: "balance",
      header: () => <div className="text-right">Outstanding balance</div>,
      cell: ({ row }) => (
        <div className="text-right font-semibold tabular-nums">
          {rupiah(row.original.balance)}
        </div>
      ),
    },
    {
      id: "open",
      header: () => <span className="sr-only">Open PO</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              onOpenOrder(
                row.original.business_unit_id,
                row.original.purchase_order_id
              )
            }
          >
            PO <ArrowUpRight aria-hidden data-icon="inline-end" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      {hasFullAccess(role) && (
        <PendingApprovalsWidget onOpenOrder={onOpenOrder} />
      )}

      <Tabs
        value={flow}
        onValueChange={(value) => {
          setFlow(value === "intercompany" ? "intercompany" : "external")
          setPage(1)
        }}
        className="gap-5"
      >
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <TabsList aria-label="Transaction type">
                <TabsTrigger value="external">Real Cash Out</TabsTrigger>
                <TabsTrigger value="intercompany">Intercompany</TabsTrigger>
              </TabsList>
              <InfoTooltip
                label="About Real Cash Out vs Intercompany"
                text="Real Cash Out tracks bills payable to external suppliers. Intercompany tracks internal group billing between PT Bangkit Mitra Unggas and principal units."
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <OptionSelect
                label="Business unit scope"
                className="w-48 sm:w-60"
                value={unit || "all"}
                options={[
                  { value: "all", label: "All business units" },
                  ...units.map((option) => ({
                    value: String(option.id),
                    label: `${option.code} - ${option.name}`,
                  })),
                ]}
                onChange={(value) => {
                  setUnit(value === "all" ? "" : value)
                  setPage(1)
                }}
              />
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void copyWhatsAppSummary()}
                    />
                  }
                >
                  <Copy aria-hidden data-icon="inline-start" />
                  Copy WA
                </TooltipTrigger>
                <TooltipContent>
                  Copy Overdue &amp; Due &le;7d Real Cash Out summary for
                  WhatsApp
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={exportCsv.isPending}
                      onClick={() => exportCsv.mutate()}
                    />
                  }
                >
                  {exportCsv.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Download aria-hidden data-icon="inline-start" />
                  )}
                  Export CSV
                </TooltipTrigger>
                <TooltipContent>
                  Export filtered AP Aging to Excel-ready CSV
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label="Refresh invoices"
                      disabled={query.isFetching}
                      onClick={() => void query.refetch()}
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(query.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Refresh open invoices</TooltipContent>
              </Tooltip>
            </div>
          </CardContent>
        </Card>

        <TabsContent value={flow} className="flex flex-col gap-5">
          <ErrorMessage error={query.error ?? exportCsv.error} />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Card>
              <CardHeader>
                <CardTitle>Total outstanding</CardTitle>
                <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5">
                    <DollarCircle aria-hidden className="size-4" />
                    {scope}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays aria-hidden className="size-4" />
                    {tanggal(today())}
                  </span>
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {query.isPending ? (
                  <Skeleton className="h-10 w-2/3" />
                ) : (
                  <p className="text-3xl font-semibold tracking-tight break-words text-primary tabular-nums sm:text-4xl">
                    {balances ? rupiah(totalDecimal) : "-"}
                  </p>
                )}
                <p className="text-sm text-muted-foreground">
                  {query.data
                    ? `${query.data.meta.total.toLocaleString("en-US")} open ${query.data.meta.total === 1 ? "invoice" : "invoices"} Ã‚Â· ${flow === "external" ? "External vendors" : "Intercompany group"}`
                    : "Open invoices"}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Aging breakdown</CardTitle>
                <CardDescription>
                  Outstanding balance grouped by due date urgency
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div
                  className="flex h-2.5 overflow-hidden rounded-md bg-muted"
                  aria-hidden
                >
                  {total > 0n &&
                    buckets.map(({ label, color }, index) => (
                      <span
                        key={label}
                        className={cn(color, "transition-all duration-300")}
                        style={{
                          width: `${Number(((cents[index] ?? 0n) * 10000n) / total) / 100}%`,
                        }}
                      />
                    ))}
                </div>
                <dl className="grid grid-cols-2 gap-3 2xl:grid-cols-4">
                  {buckets.map(({ label }, index) => {
                    const share =
                      total > 0n
                        ? Math.round(
                            Number(((cents[index] ?? 0n) * 1000n) / total) / 10
                          )
                        : 0
                    return (
                      <div
                        key={label}
                        className="flex min-w-0 flex-col gap-1.5 rounded-md border border-border bg-muted/30 p-3"
                      >
                        <dt className="flex items-center justify-between gap-1">
                          <DueDateBadge bucket={index} label={label} />
                        </dt>
                        <dd className="text-sm font-semibold break-words tabular-nums">
                          {balances ? rupiah(balances[index]) : "-"}
                        </dd>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {balances ? `${share}% of total` : ""}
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
              <CardTitle>Open invoices</CardTitle>
              <CardDescription>
                {scope} Ã‚Â·{" "}
                {flow === "external"
                  ? "External vendors"
                  : "Intercompany vendors"}{" "}
                Ã‚Â· Click any row to inspect the Purchase Order
              </CardDescription>
            </CardHeader>
            <CardContent flush>
              <DataTable
                rows={query.data?.data}
                columns={columns}
                loading={query.isPending}
                onRowClick={(row) =>
                  onOpenOrder(row.business_unit_id, row.purchase_order_id)
                }
              />
              {query.data?.data.length === 0 && (
                <EmptyState
                  icon={ListCheck}
                  title="No open invoices"
                  description="Invoices with an outstanding balance appear here once recorded on approved POs."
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

          <ExecutiveCharts />
        </TabsContent>
      </Tabs>
    </div>
  )
}
