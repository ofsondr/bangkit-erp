import { useMemo, useState } from "react"
import {
  AlertTriangle,
  ChartBar,
  Refresh,
  Warehouse,
} from "@/components/icons"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { EmptyState, ErrorMessage } from "@/components/layout/feedback"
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
import type { BusinessUnit } from "@/lib/session"
import { cn } from "@/lib/utils"
import { formatCodeLabel, tanggal, unitLabel } from "@/utils/format"
import {
  formatInventoryLocation,
  formatQty,
  formatSignedQty,
  type StockMovementKind,
  useInventoryAnalytics,
} from "./queries"

const movementKindMeta: Record<
  StockMovementKind,
  { label: string; color: ChartColor }
> = {
  PO_RECEIPT: { label: "Penerimaan PO", color: "positive" },
  SO_DELIVERY: { label: "Pengiriman SO", color: "chart-4" },
  SO_RETURN: { label: "Retur SO", color: "chart-2" },
  TRANSFER_IN: { label: "Transfer Masuk", color: "chart-6" },
  TRANSFER_OUT: { label: "Transfer Keluar", color: "negative" },
  OPENING_BALANCE: { label: "Saldo Awal", color: "chart-3" },
  ADJUSTMENT_IN: { label: "Penyesuaian (+)", color: "chart-5" },
  ADJUSTMENT_OUT: { label: "Penyesuaian (-)", color: "negative" },
}

const warehouseColors: ChartColor[] = [
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-6",
  "chart-4",
]

const periodOptions = [
  { value: "30", label: "30 hari terakhir" },
  { value: "60", label: "60 hari terakhir" },
  { value: "90", label: "90 hari terakhir" },
  { value: "180", label: "6 bulan terakhir" },
  { value: "0", label: "Semua periode" },
]

function shortNumber(value: number) {
  const abs = Math.abs(value)
  const sign = value < 0 ? "-" : ""
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}Jt`
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}Rb`
  return formatQty(value)
}

function shortDate(iso: string) {
  const parts = iso.split("-")
  if (parts.length !== 3) return iso
  const months = [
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
  const m = Number(parts[1])
  const d = Number(parts[2])
  return `${d} ${months[m - 1] ?? parts[1]}`
}

function truncateLabel(text: string, max = 24) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function InventoryCharts({
  unit,
  unitInfo,
}: {
  unit: number
  unitInfo?: BusinessUnit
}) {
  const [days, setDays] = useState(90)
  const [uom, setUom] = useState("all")
  const [trendLineMode, setTrendLineMode] = useState<"cumulative" | "net">(
    "cumulative"
  )
  const [pieMode, setPieMode] = useState<"warehouse" | "kind">("warehouse")
  const [hoveredPie, setHoveredPie] = useState<number | null>(null)

  const query = useInventoryAnalytics(unit, days, uom)
  const data = query.data
  const summary = data?.summary

  const activeUomSuffix = useMemo(() => {
    if (uom !== "all") return ` ${unitLabel(uom)}`
    if (summary && summary.available_uoms.length === 1) {
      return ` ${unitLabel(summary.available_uoms[0].uom)}`
    }
    return ""
  }, [uom, summary])

  const hasMixedUoms =
    uom === "all" && (summary?.available_uoms.length ?? 0) > 1

  const uomOptions = useMemo(() => {
    const base = [{ value: "all", label: "Semua satuan" }]
    if (!summary) return base
    return [
      ...base,
      ...summary.available_uoms.map((entry) => ({
        value: entry.uom,
        label: `${unitLabel(entry.uom)} (${entry.balance_rows} baris)`,
      })),
    ]
  }, [summary])

  const trendData = useMemo(() => {
    return (data?.movement_trend ?? []).map((row) => ({
      ...row,
      label: shortDate(row.date),
      fullDate: tanggal(row.date),
    }))
  }, [data?.movement_trend])

  const itemBarData = useMemo(() => {
    return (data?.stock_by_item ?? []).slice(0, 10).map((item) => ({
      id: `${item.item_id}-${item.uom}`,
      label: truncateLabel(
        hasMixedUoms ? `${item.item_name} (${item.uom})` : item.item_name,
        24
      ),
      fullName: item.item_name,
      sku: item.sku,
      uom: item.uom,
      balance: item.balance,
      locations: item.locations_count,
      barColor: (item.balance < 0 ? "negative" : "chart-1") as ChartColor,
    }))
  }, [data?.stock_by_item, hasMixedUoms])

  const pieData = useMemo<PieDatum[]>(() => {
    if (pieMode === "warehouse") {
      return (data?.stock_by_warehouse ?? [])
        .filter((wh) => wh.positive_balance > 0)
        .map((wh, index) => {
          const loc = formatInventoryLocation(wh.site, wh.warehouse)
          const cleanLabel = loc.secondary
            ? `${loc.primary} / ${loc.secondary}`
            : loc.primary
          return {
            label: cleanLabel,
            value: wh.positive_balance,
            color: warehouseColors[index % warehouseColors.length],
          }
        })
    }
    return (data?.movement_by_kind ?? [])
      .filter((entry) => entry.total_qty > 0)
      .map((entry) => ({
        label: movementKindMeta[entry.kind]?.label ?? formatCodeLabel(entry.kind),
        value: entry.total_qty,
        color: movementKindMeta[entry.kind]?.color ?? "chart-2",
      }))
  }, [data?.stock_by_warehouse, data?.movement_by_kind, pieMode])

  const pieLegendItems = useMemo(
    () =>
      pieData.map((slice) => ({
        label: slice.label,
        value: slice.value,
        color: slice.color,
      })),
    [pieData]
  )

  const warehouseFlowRows = useMemo(() => {
    const flowByWarehouse = new Map<
      string,
      { inbound: number; outbound: number }
    >()
    const prefix = "Gudang: "
    for (const link of data?.flow_sankey?.links ?? []) {
      if (link.target.startsWith(prefix)) {
        const label = link.target.slice(prefix.length)
        const entry = flowByWarehouse.get(label) ?? { inbound: 0, outbound: 0 }
        entry.inbound += link.value
        flowByWarehouse.set(label, entry)
      }
      if (link.source.startsWith(prefix) && link.target !== "Saldo Tersedia") {
        const label = link.source.slice(prefix.length)
        const entry = flowByWarehouse.get(label) ?? { inbound: 0, outbound: 0 }
        entry.outbound += link.value
        flowByWarehouse.set(label, entry)
      }
    }

    const balanceByWarehouse = new Map(
      (data?.stock_by_warehouse ?? []).map((wh) => [wh.label, wh])
    )
    const labels = new Set<string>([
      ...balanceByWarehouse.keys(),
      ...flowByWarehouse.keys(),
    ])

    return Array.from(labels)
      .map((label) => {
        const flow = flowByWarehouse.get(label) ?? { inbound: 0, outbound: 0 }
        const wh = balanceByWarehouse.get(label)
        const displayLabel = wh
          ? (() => {
              const loc = formatInventoryLocation(wh.site, wh.warehouse)
              return loc.secondary
                ? `${loc.primary} / ${loc.secondary}`
                : loc.primary
            })()
          : (() => {
              const parts = label.split("/").map((p) => p.trim())
              if (parts.length === 2) {
                const loc = formatInventoryLocation(parts[0], parts[1])
                return loc.secondary
                  ? `${loc.primary} / ${loc.secondary}`
                  : loc.primary
              }
              return label
            })()
        return {
          label: displayLabel,
          inbound: flow.inbound,
          outbound: flow.outbound,
          net: flow.inbound - flow.outbound,
          balance: wh?.total_balance ?? null,
          itemCount: wh?.item_count ?? 0,
          negativeRows: wh?.negative_rows ?? 0,
        }
      })
      .filter(
        (row) =>
          row.inbound > 0 ||
          row.outbound > 0 ||
          (row.balance !== null && row.balance !== 0)
      )
      .sort(
        (a, b) =>
          b.inbound + b.outbound - (a.inbound + a.outbound) ||
          Math.abs(b.balance ?? 0) - Math.abs(a.balance ?? 0)
      )
  }, [data?.flow_sankey, data?.stock_by_warehouse])

  const formatQtyWithUnit = (val: number) => `${formatQty(val)}${activeUomSuffix}`

  return (
    <div className="flex flex-col gap-6">
      <ErrorMessage error={query.error} />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm leading-5 font-semibold text-ink-strong">
                Visualisasi stok &amp; arus gudang
              </span>
              {unitInfo && (
                <Badge variant="outline">{unitInfo.code}</Badge>
              )}
              {summary?.active_uom && (
                <Badge variant="secondary">
                  Satuan: {unitLabel(summary.active_uom)}
                </Badge>
              )}
            </div>
            <p className="text-xs leading-4 text-muted-foreground">
              {hasMixedUoms
                ? "Menampilkan gabungan semua satuan. Pilih satu satuan untuk perbandingan volume yang setara."
                : summary?.since
                  ? `Rentang ${tanggal(summary.since)} s.d. ${tanggal(summary.as_of)} · ${summary.granularity === "week" ? "Agregasi mingguan" : "Agregasi harian"}.`
                  : "Menampilkan seluruh riwayat mutasi stok gudang."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <OptionSelect
              label="Rentang periode grafik"
              className="w-44"
              value={String(days)}
              options={periodOptions}
              onChange={(value) => setDays(Number(value || "90"))}
            />
            <OptionSelect
              label="Filter satuan stok"
              className="w-44"
              value={uom}
              options={uomOptions}
              onChange={(value) => {
                setUom(value || "all")
                setHoveredPie(null)
              }}
            />
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="icon"
                    variant="outline"
                    disabled={query.isFetching}
                    onClick={() => void query.refetch()}
                    aria-label="Muat ulang grafik stok"
                  />
                }
              >
                <Refresh
                  aria-hidden
                  className={cn(query.isFetching && "animate-spin")}
                />
              </TooltipTrigger>
              <TooltipContent>Muat ulang grafik stok</TooltipContent>
            </Tooltip>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total stok masuk"
          loading={query.isPending}
          value={summary ? `+${formatQty(summary.total_in)}${activeUomSuffix}` : "-"}
          hint="Penerimaan PO, retur SO, dan transfer masuk"
          tone="primary"
        />
        <MetricCard
          label="Total stok keluar"
          loading={query.isPending}
          value={summary ? `-${formatQty(summary.total_out)}${activeUomSuffix}` : "-"}
          hint="Pengiriman SO dan transfer keluar"
        />
        <MetricCard
          label="Perubahan bersih"
          loading={query.isPending}
          value={
            summary
              ? `${formatSignedQty(summary.net_change)}${activeUomSuffix}`
              : "-"
          }
          hint="Selisih masuk dikurangi keluar pada periode"
          tone={
            summary && summary.net_change < 0
              ? "destructive"
              : summary && summary.net_change > 0
                ? "primary"
                : "default"
          }
        />
        <MetricCard
          label="Aktivitas mutasi"
          loading={query.isPending}
          value={summary ? summary.movements_count.toLocaleString("id-ID") : "-"}
          hint={`${summary?.total_locations ?? 0} gudang · ${summary?.total_items ?? 0} item`}
        />
      </div>

      {!query.isPending && (data?.negative_items.length ?? 0) > 0 && (
        <Alert variant="destructive">
          <AlertTriangle aria-hidden />
          <AlertTitle>
            {data?.negative_items.length} posisi stok bernilai negatif
          </AlertTitle>
          <AlertDescription>
            Item berikut perlu rekonsiliasi penerimaan PO atau stok awal:{" "}
            {data?.negative_items
              .slice(0, 3)
              .map((item) => {
                const loc = formatInventoryLocation(item.site, item.warehouse)
                const locText = loc.secondary
                  ? `${loc.primary}/${loc.secondary}`
                  : loc.primary
                return `${item.item_name} (${locText}: ${formatQty(item.balance)} ${unitLabel(item.uom)})`
              })
              .join(", ")}
            {(data?.negative_items.length ?? 0) > 3 ? ", dan lainnya." : "."}
          </AlertDescription>
        </Alert>
      )}

      {/* 1. ComposedChart: Tren Masuk, Keluar & Saldo Kumulatif / Net */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Tren mutasi stok gudang</CardTitle>
            <CardDescription>
              Perbandingan volume masuk, keluar, dan garis{" "}
              {trendLineMode === "cumulative"
                ? "saldo kumulatif"
                : "perubahan bersih"}{" "}
              per tanggal transaksi.
            </CardDescription>
          </div>
          <CardAction>
            <Tabs
              value={trendLineMode}
              onValueChange={(v) =>
                setTrendLineMode(v === "net" ? "net" : "cumulative")
              }
            >
              <TabsList aria-label="Mode garis tren stok">
                <TabsTrigger value="cumulative">Kumulatif</TabsTrigger>
                <TabsTrigger value="net">Bersih (Net)</TabsTrigger>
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
              title="Belum ada data tren mutasi"
              description="Grafik tren otomatis terisi setelah ada penerimaan PO, pengiriman SO, retur, atau transfer stok pada periode ini."
            />
          ) : (
            <ComposedChart
              data={trendData}
              xDataKey="label"
              height={280}
              locale="id-ID"
              formatValue={formatQtyWithUnit}
              barGap={4}
              maxBarSize={26}
              summary="Grafik tren stok masuk, stok keluar, dan saldo kumulatif gudang"
            >
              <ChartGrid horizontal />
              <ChartXAxis numTicks={{ base: 4, sm: 6, lg: 9 }} />
              <ChartYAxis formatValue={shortNumber} />
              <SeriesBar
                dataKey="inbound"
                name="Stok Masuk"
                color="positive"
                fillOpacity={0.85}
              />
              <SeriesBar
                dataKey="outbound"
                name="Stok Keluar"
                color="chart-4"
                fillOpacity={0.85}
              />
              <Line
                dataKey={trendLineMode}
                name={
                  trendLineMode === "cumulative"
                    ? "Saldo Kumulatif"
                    : "Perubahan Bersih"
                }
                color="chart-1"
                strokeWidth={2.25}
                showMarkers={trendData.length <= 24}
              />
              <ChartTooltip
                rows={(point) => [
                  {
                    key: "inbound",
                    label: "Stok Masuk",
                    color: "positive",
                    value: `+${formatQty(Number(point.datum.inbound ?? 0))}${activeUomSuffix}`,
                  },
                  {
                    key: "outbound",
                    label: "Stok Keluar",
                    color: "chart-4",
                    value: `-${formatQty(Number(point.datum.outbound ?? 0))}${activeUomSuffix}`,
                  },
                  {
                    key: trendLineMode,
                    label:
                      trendLineMode === "cumulative"
                        ? "Saldo Kumulatif"
                        : "Perubahan Bersih",
                    color: "chart-1",
                    value:
                      trendLineMode === "cumulative"
                        ? formatQtyWithUnit(Number(point.datum.cumulative ?? 0))
                        : `${formatSignedQty(Number(point.datum.net ?? 0))}${activeUomSuffix}`,
                  },
                ]}
              />
              <ChartLegend className="mt-3" />
            </ComposedChart>
          )}
        </CardContent>
      </Card>

      {/* 2 & 3. Horizontal BarChart (Stok per Item) + PieChart Donut (Gudang / Jenis Mutasi) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-1">
              <CardTitle>Saldo stok terbesar per item</CardTitle>
              <CardDescription>
                Top {itemBarData.length || 10} item berdasarkan volume saldo saat
                ini{uom !== "all" ? ` (${unitLabel(uom)})` : ""}.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {query.isPending ? (
              <Skeleton className="h-72 w-full rounded-lg" />
            ) : itemBarData.length === 0 ? (
              <EmptyState
                icon={Warehouse}
                title="Belum ada saldo item"
                description="Saldo item akan tampil di sini setelah transaksi stok tercatat."
              />
            ) : (
              <BarChart
                data={itemBarData}
                xDataKey="label"
                orientation="horizontal"
                height={Math.max(260, itemBarData.length * 34)}
                locale="id-ID"
                formatValue={formatQtyWithUnit}
                summary="Grafik batang horizontal saldo stok per item"
              >
                <ChartGrid vertical />
                <BarYAxis />
                <BarXAxis formatValue={shortNumber} />
                <Bar
                  dataKey="balance"
                  name="Saldo"
                  color="chart-1"
                  colorKey="barColor"
                  lineCap={6}
                />
                <ChartTooltip
                  showCrosshair={false}
                  rows={(point) => {
                    const rowUom = String(point.datum.uom ?? "")
                    const rowBal = Number(point.datum.balance ?? 0)
                    return [
                      {
                        key: "balance",
                        label: String(point.datum.sku ?? "Saldo"),
                        color: rowBal < 0 ? "negative" : "chart-1",
                        value: `${formatQty(rowBal)} ${unitLabel(rowUom)}`,
                      },
                      {
                        key: "locations",
                        label: "Lokasi gudang",
                        color: "comparison",
                        value: `${Number(point.datum.locations ?? 0)} lokasi`,
                      },
                    ]
                  }}
                />
              </BarChart>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-1">
              <CardTitle>
                {pieMode === "warehouse"
                  ? "Distribusi stok per gudang"
                  : "Proporsi jenis mutasi"}
              </CardTitle>
              <CardDescription>
                {pieMode === "warehouse"
                  ? "Porsi saldo positif di tiap pasangan site dan gudang."
                  : "Porsi volume pergerakan berdasarkan jenis dokumen mutasi."}
              </CardDescription>
            </div>
            <CardAction>
              <Tabs
                value={pieMode}
                onValueChange={(v) => {
                  setPieMode(v === "kind" ? "kind" : "warehouse")
                  setHoveredPie(null)
                }}
              >
                <TabsList aria-label="Mode diagram komposisi">
                  <TabsTrigger value="warehouse">Per Gudang</TabsTrigger>
                  <TabsTrigger value="kind">Jenis Mutasi</TabsTrigger>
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
                title="Belum ada komposisi stok"
                description="Diagram akan tampil setelah tersedia saldo positif atau mutasi stok."
              />
            ) : (
              <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="shrink-0">
                  <PieChart
                    data={pieData}
                    size={228}
                    innerRadius={64}
                    cornerRadius={4}
                    padAngle={0.02}
                    hoveredIndex={hoveredPie}
                    onHoverChange={setHoveredPie}
                    locale="id-ID"
                    formatValue={formatQtyWithUnit}
                    groupOther={false}
                    summary="Diagram donat komposisi stok gudang"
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
                        pieMode === "warehouse" ? "Total Saldo" : "Total Volume"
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

      {/* 4. Ringkasan arus masuk, keluar & saldo per gudang */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Ringkasan arus per gudang</CardTitle>
            <CardDescription>
              Perbandingan volume masuk, keluar, selisih periode, dan saldo saat
              ini pada setiap lokasi gudang.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent flush={warehouseFlowRows.length > 0 && !query.isPending}>
          {query.isPending ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((idx) => (
                <Skeleton key={idx} className="h-10 w-full rounded-lg" />
              ))}
            </div>
          ) : warehouseFlowRows.length === 0 ? (
            <EmptyState
              icon={Warehouse}
              title="Belum ada ringkasan arus gudang"
              description="Ringkasan per gudang otomatis muncul setelah terdapat penerimaan, transfer, atau pengiriman stok pada periode ini."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lokasi Gudang</TableHead>
                    <TableHead className="text-right">Stok Masuk</TableHead>
                    <TableHead className="text-right">Stok Keluar</TableHead>
                    <TableHead className="text-right">Selisih Periode</TableHead>
                    <TableHead className="text-right">Saldo Saat Ini</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {warehouseFlowRows.map((row) => (
                    <TableRow key={row.label}>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-ink-strong">
                            {row.label}
                          </span>
                          {row.itemCount > 0 && (
                            <span className="text-xs leading-4 text-muted-foreground tabular-nums">
                              {row.itemCount} item
                            </span>
                          )}
                          {row.negativeRows > 0 && (
                            <Badge variant="destructive" appearance="dot">
                              {row.negativeRows} minus
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-medium text-success-foreground tabular-nums">
                        {row.inbound > 0
                          ? `+${formatQtyWithUnit(row.inbound)}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right text-foreground tabular-nums">
                        {row.outbound > 0
                          ? `-${formatQtyWithUnit(row.outbound)}`
                          : "—"}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-medium tabular-nums",
                          row.net < 0
                            ? "text-destructive-ink"
                            : row.net > 0
                              ? "text-success-foreground"
                              : "text-muted-foreground"
                        )}
                      >
                        {row.inbound > 0 || row.outbound > 0
                          ? `${formatSignedQty(row.net)}${activeUomSuffix}`
                          : "—"}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-semibold tabular-nums",
                          row.balance !== null && row.balance < 0
                            ? "text-destructive-ink"
                            : "text-ink-strong"
                        )}
                      >
                        {row.balance !== null
                          ? formatQtyWithUnit(row.balance)
                          : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}