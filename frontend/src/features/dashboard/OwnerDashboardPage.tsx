import { lazy, Suspense, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CalendarDays,
  ChartBar,
  Layers,
  Refresh,
  Warehouse,
} from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { MetricCard } from "@/components/layout/MetricCard"
import { OptionSelect } from "@/components/layout/OptionSelect"
import { InfoTooltip } from "@/components/layout/PageGuide"
import { EmptyState, ErrorMessage } from "@/components/layout/feedback"
import type { Page } from "@/components/layout/Sidebar"
import {
  Bar,
  BarChart,
  BarXAxis,
  BarYAxis,
} from "@/components/smoothui/bar-chart"
import {
  type ChartColor,
  ChartGrid,
  ChartLegend,
  ChartTooltip,
  ChartXAxis,
  ChartYAxis,
} from "@/components/smoothui/chart"
import {
  ComposedChart,
  Line,
  SeriesBar,
} from "@/components/smoothui/composed-chart"
import {
  PieCenter,
  PieChart,
  type PieDatum,
  PieSlice,
} from "@/components/smoothui/pie-chart"
import { getData } from "@/lib/api"
import { cn } from "@/lib/utils"
import {
  formatCodeLabel,
  itemCategoryLabels,
  rupiah,
  tanggal,
  unitLabel,
} from "@/utils/format"
import {
  formatInventoryLocation,
  formatQty,
} from "@/features/inventory/queries"

const PendingApprovalsWidget = lazy(() =>
  import("./PendingApprovalsWidget").then((module) => ({
    default: module.PendingApprovalsWidget,
  }))
)

type OwnerUnitRow = {
  id: number
  code: string
  name: string
  type: string
  ar_open: string
  ar_overdue: string
  ar_open_count: number
  ap_external_open: string
  ap_external_overdue: string
  ap_intercompany_open: string
  ap_open_count: number
  net_ar_ap: string
  stock_estimated_value: string
  stock_sku_count: number
  stock_warehouse_count: number
  stock_low_count: number
  stock_uom_summary: { uom: string; qty: string }[]
  closing_sales_gross: string
  closing_purchases_gross: string
  closing_cash_in: string
  closing_cash_out: string
  closing_net_cash: string
  vat_output: string
  vat_input_creditable: string
  vat_input_total: string
  vat_net: string
  vat_unclassified_invoices: number
  pending_po_count: number
  pending_po_amount: string
}

type OwnerTrendPoint = {
  period: string
  sales_gross: string
  purchases_gross: string
  cash_in: string
  cash_out: string
  net_cash: string
  vat_output: string
  vat_input_creditable: string
  vat_net: string
}

type OwnerStockCategory = {
  category: string
  sku_count: number
  estimated_value: string
  uoms: { uom: string; qty: string }[]
}

type OwnerLowStockItem = {
  business_unit_id: number
  business_unit_code: string
  site: string
  warehouse: string
  item_id: number
  sku: string
  name: string
  category: string
  uom: string
  balance: string
  estimated_value: string
  severity: "critical" | "warning"
}

type OwnerTopValueItem = {
  item_id: number
  sku: string
  name: string
  category: string
  uom: string
  total_qty: string
  estimated_value: string
  units: { code: string; qty: string }[]
}

type OwnerDashboardResponse = {
  period: string
  as_of: string
  available_periods: string[]
  kpis: {
    active_units: number
    ar_open_total: string
    ar_overdue_total: string
    ar_open_count: number
    ap_external_open_total: string
    ap_external_overdue_total: string
    ap_intercompany_open_total: string
    ap_open_count: number
    ap_intercompany_open_count: number
    net_ar_ap_position: string
    pending_po_count: number
    pending_po_amount: string
    pending_pr_count: number
    open_cpo_count: number
    stock_estimated_value: string
    stock_active_skus: number
    stock_warehouse_locations: number
    stock_low_alert_count: number
    stock_transfers_period_count: number
    closing_sales_gross: string
    closing_purchases_gross: string
    closing_cash_in: string
    closing_cash_out: string
    closing_net_cash: string
    vat_output: string
    vat_input_creditable: string
    vat_input_total: string
    vat_net: string
    vat_unclassified_invoices: number
  }
  units: OwnerUnitRow[]
  aging: {
    ar: {
      current: string
      days_1_30: string
      days_31_60: string
      over_60: string
    }
    ap_external: {
      overdue: string
      due_0_7: string
      due_8_14: string
      due_over_14: string
    }
    ap_intercompany: {
      overdue: string
      due_0_7: string
      due_8_14: string
      due_over_14: string
    }
  }
  monthly_trend: OwnerTrendPoint[]
  stock: {
    by_category: OwnerStockCategory[]
    low_stock_positions: OwnerLowStockItem[]
    top_value_items: OwnerTopValueItem[]
  }
  group_flow_sankey?: {
    nodes: { name: string; category?: string; color?: ChartColor }[]
    links: { source: string; target: string; value: number }[]
  }
}

const monthNamesShort = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
]

const monthNamesFull = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
]

function formatPeriodLabel(period: string, full = false) {
  const [year, monthStr] = period.split("-")
  const monthIdx = Number(monthStr) - 1
  const names = full ? monthNamesFull : monthNamesShort
  if (monthIdx < 0 || monthIdx >= 12) return period
  return full ? `${names[monthIdx]} ${year}` : `${names[monthIdx]} ${year.slice(-2)}`
}

function shortRupiah(value: number) {
  const abs = Math.abs(value)
  const sign = value < 0 ? "-" : ""
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1)}M`
  if (abs >= 1_000_000) return `${sign}${Math.round(abs / 1_000_000)}Jt`
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}Rb`
  return `${sign}${Math.round(abs)}`
}

const categoryColors: ChartColor[] = [
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-6",
  "chart-4",
  "chart-5",
]

const unitTypeLabel: Record<string, string> = {
  FARM: "Farm",
  RPA: "RPA",
  DISTRIBUTION: "Distribusi",
}

export function OwnerDashboardPage({
  onOpenOrder,
  onOpenUnitPage,
  onOpenPage,
}: {
  onOpenOrder: (unitId: number, orderId: number) => void
  onOpenUnitPage: (page: Page, unitId: number) => void
  onOpenPage: (page: Page) => void
}) {
  function onNavigate(targetPage: Page, targetUnit?: number) {
    if (targetUnit !== undefined) {
      onOpenUnitPage(targetPage, targetUnit)
    } else {
      onOpenPage(targetPage)
    }
  }
  const [period, setPeriod] = useState<string>("")
  const [trendMode, setTrendMode] = useState<"cash" | "billing" | "vat">("cash")
  const [pieMode, setPieMode] = useState<"ap" | "ar" | "stock">("ap")
  const [unitMetric, setUnitMetric] = useState<"ar_ap" | "closing" | "stock">(
    "ar_ap"
  )
  const [hoveredPie, setHoveredPie] = useState<number | null>(null)

  const query = useQuery({
    queryKey: ["dashboard-owner", period || "latest"],
    queryFn: ({ signal }) =>
      getData<OwnerDashboardResponse>("/dashboard/owner", signal, {
        period: period || undefined,
      }),
  })

  const data = query.data
  const kpis = data?.kpis
  const activePeriod = period || data?.period || ""

  const periodOptions = useMemo(() => {
    const list = data?.available_periods ?? []
    if (list.length === 0) {
      return [{ value: "latest", label: "Periode berjalan" }]
    }
    return list.map((ym) => ({
      value: ym,
      label: formatPeriodLabel(ym, true),
    }))
  }, [data?.available_periods])

  const trendData = useMemo(() => {
    return (data?.monthly_trend ?? []).map((row) => ({
      period: row.period,
      label: formatPeriodLabel(row.period, false),
      cash_in: Number(row.cash_in),
      cash_out: Number(row.cash_out),
      net_cash: Number(row.net_cash),
      sales_gross: Number(row.sales_gross),
      purchases_gross: Number(row.purchases_gross),
      net_billing: Number(row.sales_gross) - Number(row.purchases_gross),
      vat_output: Number(row.vat_output),
      vat_input_creditable: Number(row.vat_input_creditable),
      vat_net: Number(row.vat_net),
    }))
  }, [data?.monthly_trend])

  const pieData = useMemo<PieDatum[]>(() => {
    if (!data) return []
    if (pieMode === "ap") {
      const b = data.aging.ap_external
      return [
        { label: "Lewat jatuh tempo", value: Number(b.overdue), color: "negative" as ChartColor },
        { label: "0–7 hari", value: Number(b.due_0_7), color: "chart-4" as ChartColor },
        { label: "8–14 hari", value: Number(b.due_8_14), color: "chart-1" as ChartColor },
        { label: ">14 hari", value: Number(b.due_over_14), color: "chart-2" as ChartColor },
      ].filter((item) => item.value > 0)
    }
    if (pieMode === "ar") {
      const b = data.aging.ar
      return [
        { label: "Belum jatuh tempo", value: Number(b.current), color: "positive" as ChartColor },
        { label: "1–30 hari", value: Number(b.days_1_30), color: "chart-4" as ChartColor },
        { label: "31–60 hari", value: Number(b.days_31_60), color: "chart-6" as ChartColor },
        { label: ">60 hari", value: Number(b.over_60), color: "negative" as ChartColor },
      ].filter((item) => item.value > 0)
    }
    return data.stock.by_category
      .map((cat, idx) => ({
        label:
          itemCategoryLabels[cat.category] ??
          formatCodeLabel(cat.category || "LAINNYA"),
        value: Number(cat.estimated_value),
        color: categoryColors[idx % categoryColors.length],
      }))
      .filter((item) => item.value > 0)
  }, [data, pieMode])

  const pieLegendItems = useMemo(
    () =>
      pieData.map((slice) => ({
        label: slice.label,
        value: slice.value,
        color: slice.color,
      })),
    [pieData]
  )

  const unitChartData = useMemo(() => {
    return (data?.units ?? []).map((u) => ({
      code: u.code,
      name: u.name,
      ar_open: Number(u.ar_open),
      ap_external_open: Number(u.ap_external_open),
      closing_sales_gross: Number(u.closing_sales_gross),
      closing_purchases_gross: Number(u.closing_purchases_gross),
      stock_estimated_value: Number(u.stock_estimated_value),
    }))
  }, [data?.units])

  const hubSpokeSummary = useMemo(() => {
    const rawLinks = data?.group_flow_sankey?.links ?? []
    const flows = rawLinks
      .filter((link) => link.value > 0)
      .map((link) => {
        const kind: "external_buy" | "intercompany" | "external_sell" =
          link.source === "Vendor Eksternal"
            ? "external_buy"
            : link.target === "Pelanggan Eksternal"
              ? "external_sell"
              : "intercompany"
        return { ...link, kind }
      })
      .sort((a, b) => b.value - a.value)

    const externalBuyTotal = flows.reduce(
      (sum, item) => (item.kind === "external_buy" ? sum + item.value : sum),
      0
    )
    const intercompanyTotal = flows.reduce(
      (sum, item) => (item.kind === "intercompany" ? sum + item.value : sum),
      0
    )
    const externalSellTotal = flows.reduce(
      (sum, item) => (item.kind === "external_sell" ? sum + item.value : sum),
      0
    )
    const maxValue = flows.reduce((max, item) => Math.max(max, item.value), 0)

    return {
      externalBuyTotal,
      intercompanyTotal,
      externalSellTotal,
      flows,
      maxValue,
    }
  }, [data?.group_flow_sankey])

  const netArApNum = Number(kpis?.net_ar_ap_position ?? 0)
  const netCashNum = Number(kpis?.closing_net_cash ?? 0)
  const vatNetNum = Number(kpis?.vat_net ?? 0)

  return (
    <div className="flex flex-col gap-6">
      <ErrorMessage error={query.error} />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Building2 aria-hidden className="size-4 text-primary" />
              <span className="text-sm leading-5 font-semibold text-ink-strong">
                Konsolidasi Holding Bangkit Corp
              </span>
              {kpis && (
                <Badge variant="secondary">
                  {kpis.active_units} PT aktif
                </Badge>
              )}
              <InfoTooltip
                label="Tentang Dashboard Owner"
                text="Menyatukan posisi piutang (AR), utang eksternal (Real Cash Out) terpisah dari intercompany, arus kas closing bulanan, PPN, dan estimasi persediaan seluruh PT dalam satu layar."
              />
            </div>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-4 text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays aria-hidden className="size-3.5" />
                {data ? `Per ${tanggal(data.as_of)}` : "Memuat data konsolidasi…"}
              </span>
              {activePeriod && (
                <span>· Periode laporan: {formatPeriodLabel(activePeriod, true)}</span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <OptionSelect
              label="Periode laporan Owner"
              className="w-48"
              value={activePeriod || "latest"}
              options={periodOptions}
              onChange={(value) => {
                setPeriod(value === "latest" ? "" : value)
                setHoveredPie(null)
              }}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate("aging")}
            >
              AP Aging
              <ArrowUpRight aria-hidden data-icon="inline-end" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate("inventory")}
            >
              Stok &amp; Gudang
              <ArrowUpRight aria-hidden data-icon="inline-end" />
            </Button>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Muat ulang dashboard owner"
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
              <TooltipContent>Muat ulang data konsolidasi</TooltipContent>
            </Tooltip>
          </div>
        </CardContent>
      </Card>

      <Suspense fallback={null}>
        <PendingApprovalsWidget onOpenOrder={onOpenOrder} />
      </Suspense>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Piutang terbuka (AR)"
          loading={query.isPending}
          size="compact"
          value={kpis ? rupiah(kpis.ar_open_total) : "-"}
          hint={
            kpis
              ? `${kpis.ar_open_count} invoice · Lewat JT ${rupiah(kpis.ar_overdue_total)}`
              : "Tagihan pelanggan terbuka"
          }
          tone="primary"
          onClick={() => onNavigate("arAging")}
        />
        <MetricCard
          label="Utang eksternal (Real Cash Out)"
          loading={query.isPending}
          size="compact"
          value={kpis ? rupiah(kpis.ap_external_open_total) : "-"}
          hint={
            kpis
              ? `Lewat JT ${rupiah(kpis.ap_external_overdue_total)} · Intercompany ${rupiah(kpis.ap_intercompany_open_total)}`
              : "Tagihan vendor eksternal"
          }
          tone={
            kpis && Number(kpis.ap_external_overdue_total) > 0
              ? "destructive"
              : "default"
          }
          onClick={() => onNavigate("aging")}
        />
        <MetricCard
          label="Arus kas bersih periode"
          loading={query.isPending}
          size="compact"
          value={kpis ? rupiah(kpis.closing_net_cash) : "-"}
          hint={
            kpis
              ? `Masuk ${shortRupiah(Number(kpis.closing_cash_in))} · Keluar ${shortRupiah(Number(kpis.closing_cash_out))}`
              : "Penerimaan dikurangi pembayaran"
          }
          tone={netCashNum < 0 ? "destructive" : "primary"}
          onClick={() => onNavigate("closing")}
        />
        <MetricCard
          label="Estimasi nilai stok grup"
          loading={query.isPending}
          size="compact"
          value={kpis ? rupiah(kpis.stock_estimated_value) : "-"}
          hint={
            kpis
              ? `${kpis.stock_active_skus} SKU · ${kpis.stock_warehouse_locations} gudang · ${kpis.stock_low_alert_count} stok rendah`
              : "Persediaan aktif seluruh PT"
          }
          tone={
            kpis && kpis.stock_low_alert_count > 0 ? "warning" : "default"
          }
          onClick={() => onNavigate("inventory")}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="flex flex-col gap-2 py-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs leading-4 font-medium text-muted-foreground">
                Piutang dikurangi utang eksternal
              </span>
              <Badge variant="intercompany">
                Intercompany: {kpis ? `Rp ${shortRupiah(Number(kpis.ap_intercompany_open_total))}` : "-"}
              </Badge>
            </div>
            {query.isPending ? (
              <Skeleton className="h-6 w-36" />
            ) : (
              <span
                className={cn(
                  "text-lg leading-6 font-semibold tracking-tight tabular-nums",
                  netArApNum < 0 ? "text-destructive-ink" : "text-ink-strong"
                )}
              >
                {kpis ? rupiah(kpis.net_ar_ap_position) : "-"}
              </span>
            )}
            <span className="text-xs leading-4 text-muted-foreground">
              Utang antar-PT dihitung terpisah.
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-2 py-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs leading-4 font-medium text-muted-foreground">
                Posisi PPN bulanan (Keluaran − Masukan)
              </span>
              <Badge
                variant={
                  vatNetNum > 0
                    ? "warning"
                    : vatNetNum < 0
                      ? "success"
                      : "secondary"
                }
              >
                {vatNetNum > 0
                  ? "Kurang Bayar"
                  : vatNetNum < 0
                    ? "Lebih Bayar"
                    : "Nihil"}
              </Badge>
            </div>
            {query.isPending ? (
              <Skeleton className="h-6 w-36" />
            ) : (
              <span className="text-lg leading-6 font-semibold tracking-tight text-ink-strong tabular-nums">
                {kpis ? rupiah(Math.abs(vatNetNum)) : "-"}
              </span>
            )}
            <span className="text-xs leading-4 text-muted-foreground tabular-nums">
              {kpis
                ? `Keluaran ${rupiah(kpis.vat_output)} · Masukan ${rupiah(kpis.vat_input_creditable)}`
                : "Konsolidasi PPN seluruh PT"}
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-2 py-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs leading-4 font-medium text-muted-foreground">
                Nilai PO menunggu persetujuan
              </span>
              <Badge
                variant={
                  kpis && kpis.pending_po_count > 0 ? "warning" : "secondary"
                }
              >
                {kpis?.pending_po_count ?? 0} PO
              </Badge>
            </div>
            {query.isPending ? (
              <Skeleton className="h-6 w-36" />
            ) : (
              <span className="text-lg leading-6 font-semibold tracking-tight text-ink-strong tabular-nums">
                {kpis ? rupiah(kpis.pending_po_amount) : "-"}
              </span>
            )}
            <span className="text-xs leading-4 text-muted-foreground tabular-nums">
              {kpis
                ? `${kpis.open_cpo_count} PO Pelanggan aktif · ${kpis.stock_transfers_period_count} transfer stok bulan ini`
                : "Menunggu tindak lanjut"}
            </span>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader>
            <div className="flex flex-col gap-1">
              <CardTitle>
                {trendMode === "cash"
                  ? "Tren arus kas bulanan grup"
                  : trendMode === "billing"
                    ? "Tren omzet penjualan vs pembelian"
                    : "Tren PPN keluaran vs masukan"}
              </CardTitle>
              <CardDescription>
                {trendMode === "cash"
                  ? "Penerimaan kas (AR), pembayaran kas (AP), dan garis kas bersih lintas PT."
                  : trendMode === "billing"
                    ? "Total tagihan penjualan bruto dibandingkan pembelian bruto per bulan."
                    : "Perbandingan PPN keluaran, PPN masukan kreditabel, dan saldo PPN bersih."}
              </CardDescription>
            </div>
            <CardAction>
              <Tabs
                value={trendMode}
                onValueChange={(v) =>
                  setTrendMode(
                    v === "billing" ? "billing" : v === "vat" ? "vat" : "cash"
                  )
                }
              >
                <TabsList aria-label="Pilih metrik tren bulanan">
                  <TabsTrigger value="cash">Arus Kas</TabsTrigger>
                  <TabsTrigger value="billing">Omzet/Beli</TabsTrigger>
                  <TabsTrigger value="vat">PPN</TabsTrigger>
                </TabsList>
              </Tabs>
            </CardAction>
          </CardHeader>
          <CardContent>
            {query.isPending ? (
              <Skeleton className="h-72 w-full rounded-lg" />
            ) : trendData.length === 0 ? (
              <EmptyState
                icon={ChartBar}
                title="Belum ada data tren bulanan"
                description="Tren bulanan muncul otomatis setelah invoice atau pembayaran tercatat."
              />
            ) : (
              <ComposedChart
                data={trendData}
                xDataKey="label"
                height={280}
                locale="id-ID"
                formatValue={(v) => rupiah(v)}
                barGap={6}
                maxBarSize={28}
                summary="Grafik tren bulanan konsolidasi Bangkit Corp"
              >
                <ChartGrid horizontal />
                <ChartXAxis numTicks={6} />
                <ChartYAxis formatValue={shortRupiah} />
                {trendMode === "cash" ? (
                  <>
                    <SeriesBar
                      dataKey="cash_in"
                      name="Kas Masuk"
                      color="positive"
                      fillOpacity={0.85}
                    />
                    <SeriesBar
                      dataKey="cash_out"
                      name="Kas Keluar"
                      color="chart-4"
                      fillOpacity={0.85}
                    />
                    <Line
                      dataKey="net_cash"
                      name="Kas Bersih"
                      color="chart-1"
                      strokeWidth={2.25}
                      showMarkers
                    />
                  </>
                ) : trendMode === "billing" ? (
                  <>
                    <SeriesBar
                      dataKey="sales_gross"
                      name="Penjualan Bruto"
                      color="chart-2"
                      fillOpacity={0.85}
                    />
                    <SeriesBar
                      dataKey="purchases_gross"
                      name="Pembelian Bruto"
                      color="chart-6"
                      fillOpacity={0.85}
                    />
                    <Line
                      dataKey="net_billing"
                      name="Selisih Bruto"
                      color="chart-1"
                      strokeWidth={2.25}
                      showMarkers
                    />
                  </>
                ) : (
                  <>
                    <SeriesBar
                      dataKey="vat_output"
                      name="PPN Keluaran"
                      color="chart-1"
                      fillOpacity={0.85}
                    />
                    <SeriesBar
                      dataKey="vat_input_creditable"
                      name="PPN Masukan"
                      color="positive"
                      fillOpacity={0.85}
                    />
                    <Line
                      dataKey="vat_net"
                      name="PPN Bersih"
                      color="chart-4"
                      strokeWidth={2.25}
                      showMarkers
                    />
                  </>
                )}
                <ChartTooltip />
                <ChartLegend className="mt-3" />
              </ComposedChart>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <div className="flex flex-col gap-1">
              <CardTitle>
                {pieMode === "ap"
                  ? "Aging utang eksternal"
                  : pieMode === "ar"
                    ? "Aging piutang pelanggan"
                    : "Komposisi nilai stok"}
              </CardTitle>
              <CardDescription>
                {pieMode === "ap"
                  ? "Real Cash Out saja (tidak termasuk intercompany)."
                  : pieMode === "ar"
                    ? "Distribusi sisa piutang terbuka seluruh PT."
                    : "Estimasi nilai persediaan berdasarkan kategori item."}
              </CardDescription>
            </div>
            <CardAction>
              <Tabs
                value={pieMode}
                onValueChange={(v) => {
                  setPieMode(v === "ar" ? "ar" : v === "stock" ? "stock" : "ap")
                  setHoveredPie(null)
                }}
              >
                <TabsList aria-label="Mode diagram komposisi owner">
                  <TabsTrigger value="ap">AP</TabsTrigger>
                  <TabsTrigger value="ar">AR</TabsTrigger>
                  <TabsTrigger value="stock">Stok</TabsTrigger>
                </TabsList>
              </Tabs>
            </CardAction>
          </CardHeader>
          <CardContent>
            {query.isPending ? (
              <Skeleton className="h-72 w-full rounded-lg" />
            ) : pieData.length === 0 ? (
              <EmptyState
                icon={ChartBar}
                title="Belum ada data komposisi"
                description="Belum ada saldo terbuka atau stok aktif untuk kategori ini."
              />
            ) : (
              <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="shrink-0">
                  <PieChart
                    data={pieData}
                    size={216}
                    innerRadius={60}
                    cornerRadius={4}
                    padAngle={0.02}
                    hoveredIndex={hoveredPie}
                    onHoverChange={setHoveredPie}
                    locale="id-ID"
                    formatValue={(v) => shortRupiah(v)}
                    groupOther={false}
                    summary="Diagram donat komposisi finansial dan stok grup"
                  >
                    {pieData.map((slice, index) => (
                      <PieSlice
                        key={slice.label}
                        index={index}
                        color={slice.color}
                      />
                    ))}
                    <PieCenter
                      defaultLabel={
                        pieMode === "ap"
                          ? "AP Eksternal"
                          : pieMode === "ar"
                            ? "Total AR"
                            : "Nilai Stok"
                      }
                    />
                  </PieChart>
                </div>
                <ChartLegend
                  items={pieLegendItems}
                  hoveredIndex={hoveredPie}
                  onHoverChange={setHoveredPie}
                  layout="column"
                  className="w-full min-w-0 flex-1"
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <details className="rounded-xl border border-border bg-card">
        <summary className="cursor-pointer rounded-xl px-4 py-3 text-sm font-medium focus-visible:outline-ring">
          Perbandingan PT dan alur transaksi
        </summary>
        <div className="grid gap-4 p-4 pt-0 xl:grid-cols-12">
          <Card className="xl:col-span-6">
            <CardHeader>
              <div className="flex flex-col gap-1">
                <CardTitle>Perbandingan kinerja antar-PT</CardTitle>
                <CardDescription>
                  {unitMetric === "ar_ap"
                    ? "Sisa piutang (AR) dibandingkan utang eksternal (Real Cash Out) per PT."
                    : unitMetric === "closing"
                      ? "Penjualan bruto dibandingkan pembelian bruto pada periode terpilih."
                      : "Estimasi nilai persediaan gudang aktif per PT."}
                </CardDescription>
              </div>
              <CardAction>
                <Tabs
                  value={unitMetric}
                  onValueChange={(v) =>
                    setUnitMetric(
                      v === "closing"
                        ? "closing"
                        : v === "stock"
                          ? "stock"
                          : "ar_ap"
                    )
                  }
                >
                  <TabsList aria-label="Metrik perbandingan antar PT">
                    <TabsTrigger value="ar_ap">AR / AP</TabsTrigger>
                    <TabsTrigger value="closing">Omzet</TabsTrigger>
                    <TabsTrigger value="stock">Stok</TabsTrigger>
                  </TabsList>
                </Tabs>
              </CardAction>
            </CardHeader>
            <CardContent>
              {query.isPending ? (
                <Skeleton className="h-72 w-full rounded-lg" />
              ) : unitChartData.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="Belum ada data antar-PT"
                  description="Unit bisnis aktif akan dibandingkan di sini."
                />
              ) : (
                <BarChart
                  data={unitChartData}
                  xDataKey="code"
                  height={280}
                  locale="id-ID"
                  formatValue={(v) => rupiah(v)}
                  summary="Grafik perbandingan kinerja keuangan dan persediaan antar PT"
                >
                  <ChartGrid horizontal />
                  <BarXAxis />
                  <BarYAxis formatValue={shortRupiah} />
                  {unitMetric === "ar_ap" ? (
                    <>
                      <Bar
                        dataKey="ar_open"
                        name="Piutang (AR)"
                        color="chart-2"
                        lineCap={6}
                      />
                      <Bar
                        dataKey="ap_external_open"
                        name="Utang Eksternal"
                        color="chart-4"
                        lineCap={6}
                      />
                    </>
                  ) : unitMetric === "closing" ? (
                    <>
                      <Bar
                        dataKey="closing_sales_gross"
                        name="Penjualan Bruto"
                        color="positive"
                        lineCap={6}
                      />
                      <Bar
                        dataKey="closing_purchases_gross"
                        name="Pembelian Bruto"
                        color="chart-1"
                        lineCap={6}
                      />
                    </>
                  ) : (
                    <Bar
                      dataKey="stock_estimated_value"
                      name="Estimasi Nilai Stok"
                      color="chart-1"
                      lineCap={6}
                    />
                  )}
                  <ChartTooltip showCrosshair={false} />
                  <ChartLegend className="mt-3" />
                </BarChart>
              )}
            </CardContent>
          </Card>

          <Card className="xl:col-span-6">
            <CardHeader>
              <div className="flex flex-col gap-1">
                <CardTitle>Alur pembelian dan penjualan</CardTitle>
                <CardDescription>
                  Nilai pembelian eksternal, pasokan intercompany (Farm/RPA →
                  Distribusi), dan penjualan ke pelanggan eksternal.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {query.isPending ? (
                <div className="flex flex-col gap-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    {[0, 1, 2].map((idx) => (
                      <Skeleton key={idx} className="h-16 w-full rounded-lg" />
                    ))}
                  </div>
                  <div className="flex flex-col gap-3">
                    {[0, 1, 2, 3].map((idx) => (
                      <Skeleton key={idx} className="h-10 w-full rounded-lg" />
                    ))}
                  </div>
                </div>
              ) : hubSpokeSummary.flows.length === 0 ? (
                <EmptyState
                  icon={Layers}
                  title="Belum ada alur transaksi lintas PT"
                  description="Ringkasan Hub-and-Spoke akan muncul otomatis dari PO disetujui dan tagihan penjualan."
                />
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="surface-inset flex flex-col gap-1 px-3 py-3">
                      <span className="text-xs leading-4 text-muted-foreground">
                        Beli Eksternal
                      </span>
                      <span
                        className="text-base leading-snug font-semibold text-ink-strong tabular-nums"
                        title={rupiah(hubSpokeSummary.externalBuyTotal)}
                      >
                        Rp {shortRupiah(hubSpokeSummary.externalBuyTotal)}
                      </span>
                    </div>
                    <div className="surface-inset flex flex-col gap-1 px-3 py-3">
                      <span className="text-xs leading-4 text-muted-foreground">
                        Intercompany
                      </span>
                      <span
                        className="text-base leading-snug font-semibold text-intercompany-ink tabular-nums"
                        title={rupiah(hubSpokeSummary.intercompanyTotal)}
                      >
                        Rp {shortRupiah(hubSpokeSummary.intercompanyTotal)}
                      </span>
                    </div>
                    <div className="surface-inset flex flex-col gap-1 px-3 py-3">
                      <span className="text-xs leading-4 text-muted-foreground">
                        Jual Eksternal
                      </span>
                      <span
                        className="text-base leading-snug font-semibold text-success-foreground tabular-nums"
                        title={rupiah(hubSpokeSummary.externalSellTotal)}
                      >
                        Rp {shortRupiah(hubSpokeSummary.externalSellTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3">
                    {hubSpokeSummary.flows.slice(0, 6).map((flow) => {
                      const widthPct =
                        hubSpokeSummary.maxValue > 0
                          ? Math.max(
                              4,
                              Math.round(
                                (flow.value / hubSpokeSummary.maxValue) * 100
                              )
                            )
                          : 0
                      const badgeVariant =
                        flow.kind === "intercompany"
                          ? "intercompany"
                          : flow.kind === "external_sell"
                            ? "success"
                            : "outline"
                      const badgeLabel =
                        flow.kind === "intercompany"
                          ? "Interco"
                          : flow.kind === "external_sell"
                            ? "Jual"
                            : "Beli"
                      const barClass =
                        flow.kind === "intercompany"
                          ? "bg-intercompany"
                          : flow.kind === "external_sell"
                            ? "bg-success"
                            : "bg-chart-4"

                      return (
                        <div
                          key={`${flow.source}-${flow.target}`}
                          className="flex flex-col gap-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-sm leading-5">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <Badge variant={badgeVariant} appearance="dot">
                                {badgeLabel}
                              </Badge>
                              <span className="truncate font-medium text-ink-strong">
                                {flow.source}
                              </span>
                              <span
                                aria-hidden
                                className="text-muted-foreground"
                              >
                                →
                              </span>
                              <span className="truncate font-medium text-ink-strong">
                                {flow.target}
                              </span>
                            </div>
                            <span className="shrink-0 font-semibold text-ink-strong tabular-nums">
                              {rupiah(flow.value)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-recessed">
                            <div
                              className={cn("h-full rounded-full", barClass)}
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                    {hubSpokeSummary.flows.length > 6 && (
                      <span className="text-xs leading-4 text-muted-foreground">
                        Menampilkan 6 jalur transaksi terbesar dari{" "}
                        {hubSpokeSummary.flows.length} jalur aktif.
                      </span>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </details>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Ringkasan per PT</CardTitle>
          </div>
        </CardHeader>
        <CardContent flush>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Unit Bisnis</TableHead>
                  <TableHead className="text-right">Piutang (AR)</TableHead>
                  <TableHead className="text-right">Utang Eksternal</TableHead>
                  <TableHead className="text-right">Intercompany</TableHead>
                  <TableHead className="text-right">Kas Bersih</TableHead>
                  <TableHead className="text-right">Estimasi Stok</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.isPending ? (
                  [0, 1, 2, 3].map((row) => (
                    <TableRow key={row}>
                      <TableCell colSpan={7}>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : (data?.units ?? []).length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-8 text-center text-muted-foreground"
                    >
                      Belum ada unit bisnis aktif.
                    </TableCell>
                  </TableRow>
                ) : (
                  (data?.units ?? []).map((u) => {
                    const netCash = Number(u.closing_net_cash)
                    return (
                      <TableRow key={u.id}>
                        <TableCell>
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-ink-strong">
                                {u.code}
                              </span>
                              <Badge variant="outline" appearance="dot">
                                {unitTypeLabel[u.type] ?? formatCodeLabel(u.type)}
                              </Badge>
                              {u.stock_low_count > 0 && (
                                <Badge variant="warning">
                                  {u.stock_low_count} stok rendah
                                </Badge>
                              )}
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {u.name}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {rupiah(u.ar_open)}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {rupiah(u.ap_external_open)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground tabular-nums">
                          {rupiah(u.ap_intercompany_open)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right font-semibold tabular-nums",
                            netCash < 0
                              ? "text-destructive-ink"
                              : "text-success-foreground"
                          )}
                        >
                          {rupiah(u.closing_net_cash)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          <div className="flex flex-col items-end">
                            <span className="font-medium">
                              {rupiah(u.stock_estimated_value)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {u.stock_sku_count} SKU · {u.stock_warehouse_count} gudang
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => onNavigate("arAging", u.id)}
                            >
                              AR
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => onNavigate("inventory", u.id)}
                            >
                              Stok
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => onNavigate("closing", u.id)}
                            >
                              Closing
                              <ArrowUpRight aria-hidden data-icon="inline-end" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <AlertTriangle aria-hidden className="size-4 text-warning" />
              <CardTitle>Posisi stok rendah lintas PT</CardTitle>
            </div>
            <CardDescription>
              Item gudang dengan saldo menipis (&le; 150 satuan) yang perlu
              dipantau untuk pengadaan ulang.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {query.isPending ? (
              [0, 1, 2].map((idx) => (
                <Skeleton key={idx} className="h-14 w-full rounded-lg" />
              ))
            ) : (data?.stock.low_stock_positions ?? []).length === 0 ? (
              <EmptyState
                icon={Warehouse}
                title="Semua posisi stok aman"
                description="Tidak ada lokasi gudang dengan saldo menipis saat ini."
              />
            ) : (
              (data?.stock.low_stock_positions ?? []).map((item) => {
                const loc = formatInventoryLocation(item.site, item.warehouse)
                const locText = loc.secondary
                  ? `${loc.primary} / ${loc.secondary}`
                  : loc.primary
                return (
                <div
                  key={`${item.business_unit_id}-${item.site}-${item.warehouse}-${item.item_id}-${item.uom}`}
                  className="surface-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{item.business_unit_code}</Badge>
                      <span className="font-medium text-ink-strong">
                        {item.name}
                      </span>
                      <Badge
                        variant={
                          item.severity === "critical" ? "destructive" : "warning"
                        }
                        appearance="dot"
                      >
                        {item.severity === "critical" ? "Kritis" : "Rendah"}
                      </Badge>
                    </div>
                    <span className="text-xs text-muted-foreground" title={loc.title}>
                      {item.sku} · {locText}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatQty(item.balance)} {unitLabel(item.uom)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onNavigate("inventory", item.business_unit_id)
                      }
                    >
                      Buka
                    </Button>
                  </div>
                </div>
              )})
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Warehouse aria-hidden className="size-4 text-primary" />
              <CardTitle>Persediaan bernilai tertinggi</CardTitle>
            </div>
            <CardDescription>
              Top item dengan estimasi nilai persediaan terbesar di seluruh PT.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {query.isPending ? (
              [0, 1, 2].map((idx) => (
                <Skeleton key={idx} className="h-14 w-full rounded-lg" />
              ))
            ) : (data?.stock.top_value_items ?? []).length === 0 ? (
              <EmptyState
                icon={Warehouse}
                title="Belum ada valuasi persediaan"
                description="Estimasi nilai stok dihitung otomatis dari harga rata-rata PO/SO."
              />
            ) : (
              (data?.stock.top_value_items ?? []).slice(0, 6).map((item) => (
                <div
                  key={`${item.item_id}-${item.uom}`}
                  className="surface-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink-strong">
                        {item.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.sku}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.units.map((u) => (
                        <Badge
                          key={u.code}
                          variant="secondary"
                          className="tabular-nums"
                        >
                          {u.code}: {formatQty(u.qty)} {unitLabel(item.uom)}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col items-end tabular-nums">
                    <span className="text-sm font-semibold text-ink-strong">
                      {rupiah(item.estimated_value)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Total {formatQty(item.total_qty)} {unitLabel(item.uom)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
