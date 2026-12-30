import { useState } from "react"
import { Area, AreaChart } from "@/components/smoothui/area-chart"
import { Bar, BarChart, BarXAxis, BarYAxis } from "@/components/smoothui/bar-chart"
import {
  ChartGrid,
  ChartTooltip,
  ChartXAxis,
  ChartYAxis,
  type ChartColor,
  chartColorVar,
} from "@/components/smoothui/chart"
import {
  PieCenter,
  PieChart,
  PieSlice,
  type PieDatum,
} from "@/components/smoothui/pie-chart"
import { AreaSparkline } from "@/components/smoothui/sparkline"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { itemCategoryLabels, rupiah } from "@/utils/format"
import {
  formatPeriodLabel,
  formatQty,
  shortRupiah,
  type OwnerDashboardResponse,
  type OwnerMonthlyTrendPoint,
  type OwnerStockCategory,
  type OwnerUnitSummary,
} from "./ownerTypes"

function LegendSwatch({
  color,
  label,
}: {
  color: ChartColor
  label: string
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs leading-4 text-muted-foreground">
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-[3px]"
        style={{ backgroundColor: chartColorVar(color) }}
      />
      <span>{label}</span>
    </span>
  )
}

export function OwnerKpiSparkline({
  trend,
  metric,
  color,
  label,
}: {
  trend: OwnerMonthlyTrendPoint[]
  metric: "sales_gross" | "net_cash" | "vat_net"
  color: ChartColor
  label: string
}) {
  if (trend.length < 2) return null
  const points = trend.map((row) => ({
    period: formatPeriodLabel(row.period, true),
    value: Number(row[metric]),
  }))

  return (
    <div className="mt-1">
      <AreaSparkline
        aria-label={label}
        color={color}
        data={points}
        dataKey="value"
        formatValue={(v) => rupiah(v)}
        height={28}
      />
    </div>
  )
}

export function UnitArApBarChart({ units }: { units: OwnerUnitSummary[] }) {
  const rows = units.map((u) => ({
    code: u.code,
    name: `${u.code} · ${u.name}`,
    arOpen: Number(u.ar_open),
    apExtOpen: Number(u.ap_external_open),
    apIcOpen: Number(u.ap_intercompany_open),
  }))

  const hasData = rows.some(
    (r) => r.arOpen > 0 || r.apExtOpen > 0 || r.apIcOpen > 0
  )

  if (!hasData) {
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">
        Belum ada saldo piutang atau utang terbuka lintas PT.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <LegendSwatch color="chart-2" label="Piutang Terbuka (AR)" />
        <LegendSwatch color="chart-4" label="Utang Eksternal (AP)" />
        <LegendSwatch color="chart-6" label="Utang Intercompany" />
      </div>
      <BarChart
        aria-label="Perbandingan AR terbuka, AP eksternal, dan AP intercompany per PT"
        barGap={0.28}
        data={rows}
        formatValue={(v) => rupiah(v)}
        height={252}
        locale="id-ID"
        xDataKey="code"
      >
        <ChartGrid horizontal vertical={false} />
        <BarXAxis showAllLabels />
        <BarYAxis formatValue={shortRupiah} numTicks={4} />
        <Bar color="chart-2" dataKey="arOpen" lineCap={6} name="Piutang (AR)" />
        <Bar
          color="chart-4"
          dataKey="apExtOpen"
          lineCap={6}
          name="Utang Eksternal (AP)"
        />
        <Bar
          color="chart-6"
          dataKey="apIcOpen"
          lineCap={6}
          name="Utang Intercompany"
        />
        <ChartTooltip
          rows={(point) => {
            const row = rows[point.index]
            if (!row) return point.rows
            return [
              {
                key: "arOpen",
                label: "Piutang (AR)",
                color: "chart-2",
                value: rupiah(row.arOpen),
              },
              {
                key: "apExtOpen",
                label: "Utang Eksternal (AP)",
                color: "chart-4",
                value: rupiah(row.apExtOpen),
              },
              {
                key: "apIcOpen",
                label: "Utang Intercompany",
                color: "chart-6",
                value: rupiah(row.apIcOpen),
              },
            ]
          }}
        />
      </BarChart>
    </div>
  )
}

export function AgingCompositionPieChart({
  aging,
}: {
  aging: OwnerDashboardResponse["aging"]
}) {
  const [mode, setMode] = useState<"ar" | "ap">("ap")

  const arSlices: (PieDatum & { color: ChartColor })[] = [
    { label: "Belum JT", value: Number(aging.ar.current), color: "positive" },
    { label: "1–30 hari", value: Number(aging.ar.days_1_30), color: "chart-2" },
    {
      label: "31–60 hari",
      value: Number(aging.ar.days_31_60),
      color: "chart-4",
    },
    { label: ">60 hari", value: Number(aging.ar.over_60), color: "negative" },
  ]

  const apSlices: (PieDatum & { color: ChartColor })[] = [
    {
      label: "Lewat JT",
      value: Number(aging.ap_external.overdue),
      color: "negative",
    },
    {
      label: "JT 0–7 hari",
      value: Number(aging.ap_external.due_0_7),
      color: "chart-4",
    },
    {
      label: "JT 8–14 hari",
      value: Number(aging.ap_external.due_8_14),
      color: "chart-2",
    },
    {
      label: "JT >14 hari",
      value: Number(aging.ap_external.due_over_14),
      color: "positive",
    },
  ]

  const rawSlices = mode === "ar" ? arSlices : apSlices
  const activeSlices = rawSlices.filter((s) => s.value > 0)
  const total = rawSlices.reduce((sum, s) => sum + s.value, 0)

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        value={mode}
        onValueChange={(val) => setMode(val as "ar" | "ap")}
      >
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="ap">Utang Eksternal (AP)</TabsTrigger>
          <TabsTrigger value="ar">Piutang (AR)</TabsTrigger>
        </TabsList>
      </Tabs>

      {total <= 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Tidak ada tagihan terbuka untuk kategori ini.
        </p>
      ) : (
        <div className="grid items-center gap-4 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <PieChart
              aria-label={
                mode === "ar"
                  ? "Komposisi umur piutang AR lintas PT"
                  : "Komposisi umur utang eksternal AP lintas PT"
              }
              cornerRadius={6}
              data={activeSlices}
              formatValue={(v) => rupiah(v)}
              groupOther={false}
              height={210}
              innerRadius={56}
              locale="id-ID"
              padAngle={0.03}
            >
              {activeSlices.map((slice, index) => (
                <PieSlice
                  color={slice.color}
                  hoverEffect="grow"
                  index={index}
                  key={`${mode}-${slice.label}`}
                />
              ))}
              <PieCenter
                defaultLabel={mode === "ar" ? "Total AR" : "Total AP"}
              >
                {({ label, value }) => (
                  <div className="flex flex-col items-center text-center">
                    <span className="text-[11px] leading-4 font-medium text-muted-foreground">
                      {label}
                    </span>
                    <span className="font-heading text-sm leading-5 font-semibold tracking-tight text-ink-strong tabular-nums">
                      Rp {shortRupiah(value)}
                    </span>
                    <span className="text-[11px] leading-4 text-muted-foreground tabular-nums">
                      {Math.round((value / total) * 100)}%
                    </span>
                  </div>
                )}
              </PieCenter>
            </PieChart>
          </div>

          <dl className="flex flex-col gap-2 sm:col-span-6">
            {rawSlices.map((slice) => {
              const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0
              return (
                <div
                  key={slice.label}
                  className="surface-inset flex items-center justify-between gap-2 px-3 py-2"
                >
                  <dt className="flex min-w-0 items-center gap-2 text-xs leading-4 font-medium text-ink-strong">
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: chartColorVar(slice.color) }}
                    />
                    <span className="truncate">{slice.label}</span>
                  </dt>
                  <dd className="flex shrink-0 flex-col items-end tabular-nums">
                    <span className="text-xs leading-4 font-semibold text-ink-strong">
                      {rupiah(slice.value)}
                    </span>
                    <span className="text-[11px] leading-3.5 text-muted-foreground">
                      {pct}%
                    </span>
                  </dd>
                </div>
              )
            })}
          </dl>
        </div>
      )}
    </div>
  )
}

export function MonthlyTrendAreaChart({
  trend,
}: {
  trend: OwnerMonthlyTrendPoint[]
}) {
  const [view, setView] = useState<"cash" | "gross" | "vat">("cash")

  const rows = trend.map((point) => ({
    label: formatPeriodLabel(point.period, true),
    fullLabel: formatPeriodLabel(point.period),
    cashIn: Number(point.cash_in),
    cashOut: Number(point.cash_out),
    salesGross: Number(point.sales_gross),
    purchasesGross: Number(point.purchases_gross),
    vatOutput: Number(point.vat_output),
    vatInput: Number(point.vat_input_creditable),
  }))

  const config =
    view === "cash"
      ? {
          firstKey: "cashIn" as const,
          firstLabel: "Kas Masuk (Pelunasan AR)",
          firstColor: "positive" as ChartColor,
          secondKey: "cashOut" as const,
          secondLabel: "Kas Keluar (Pembayaran AP)",
          secondColor: "chart-4" as ChartColor,
          ariaLabel: "Tren arus kas masuk dan kas keluar bulanan lintas PT",
        }
      : view === "gross"
        ? {
            firstKey: "salesGross" as const,
            firstLabel: "Penjualan Bruto (AR)",
            firstColor: "chart-2" as ChartColor,
            secondKey: "purchasesGross" as const,
            secondLabel: "Pembelian Bruto (AP)",
            secondColor: "chart-1" as ChartColor,
            ariaLabel: "Tren penjualan bruto dan pembelian bruto bulanan lintas PT",
          }
        : {
            firstKey: "vatOutput" as const,
            firstLabel: "PPN Keluaran",
            firstColor: "chart-2" as ChartColor,
            secondKey: "vatInput" as const,
            secondLabel: "PPN Masukan Dikreditkan",
            secondColor: "chart-3" as ChartColor,
            ariaLabel: "Tren PPN keluaran dan masukan bulanan lintas PT",
          }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={view}
          onValueChange={(val) => setView(val as "cash" | "gross" | "vat")}
        >
          <TabsList>
            <TabsTrigger value="cash">Arus Kas</TabsTrigger>
            <TabsTrigger value="gross">Omzet vs Belanja</TabsTrigger>
            <TabsTrigger value="vat">PPN Bulanan</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-4">
          <LegendSwatch color={config.firstColor} label={config.firstLabel} />
          <LegendSwatch color={config.secondColor} label={config.secondLabel} />
        </div>
      </div>

      <AreaChart
        aria-label={config.ariaLabel}
        data={rows}
        formatValue={(v) => rupiah(v)}
        height={240}
        locale="id-ID"
        xDataKey="label"
      >
        <ChartGrid horizontal vertical={false} />
        <ChartXAxis hoverEffect="highlight" numTicks={rows.length} />
        <ChartYAxis formatValue={shortRupiah} numTicks={4} />
        <Area
          color={config.firstColor}
          curve="monotone"
          dataKey={config.firstKey}
          fillOpacity={0.22}
          name={config.firstLabel}
          showMarkers
        />
        <Area
          color={config.secondColor}
          curve="monotone"
          dataKey={config.secondKey}
          fillOpacity={0.18}
          name={config.secondLabel}
          showMarkers
        />
        <ChartTooltip
          rows={(point) => {
            const row = rows[point.index]
            if (!row) return point.rows
            return [
              {
                key: config.firstKey,
                label: config.firstLabel,
                color: config.firstColor,
                value: rupiah(row[config.firstKey]),
              },
              {
                key: config.secondKey,
                label: config.secondLabel,
                color: config.secondColor,
                value: rupiah(row[config.secondKey]),
              },
            ]
          }}
        />
      </AreaChart>
    </div>
  )
}

export function UnitVatBarChart({ units }: { units: OwnerUnitSummary[] }) {
  const rows = units.map((u) => ({
    code: u.code,
    vatOutput: Number(u.vat_output),
    vatInput: Number(u.vat_input_creditable),
    vatNet: Number(u.vat_net),
  }))

  const hasData = rows.some((r) => r.vatOutput > 0 || r.vatInput > 0)

  if (!hasData) {
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">
        Belum ada PPN tercatat pada periode closing ini.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <LegendSwatch color="chart-2" label="PPN Keluaran" />
        <LegendSwatch color="chart-3" label="PPN Masukan Dikreditkan" />
      </div>
      <BarChart
        aria-label="Perbandingan PPN keluaran dan masukan dikreditkan per PT"
        barGap={0.28}
        data={rows}
        formatValue={(v) => rupiah(v)}
        height={232}
        locale="id-ID"
        xDataKey="code"
      >
        <ChartGrid horizontal vertical={false} />
        <BarXAxis showAllLabels />
        <BarYAxis formatValue={shortRupiah} numTicks={4} />
        <Bar
          color="chart-2"
          dataKey="vatOutput"
          lineCap={6}
          name="PPN Keluaran"
        />
        <Bar
          color="chart-3"
          dataKey="vatInput"
          lineCap={6}
          name="PPN Masukan Dikreditkan"
        />
        <ChartTooltip
          rows={(point) => {
            const row = rows[point.index]
            if (!row) return point.rows
            return [
              {
                key: "vatOutput",
                label: "PPN Keluaran",
                color: "chart-2",
                value: rupiah(row.vatOutput),
              },
              {
                key: "vatInput",
                label: "PPN Masukan",
                color: "chart-3",
                value: rupiah(row.vatInput),
              },
              {
                key: "vatNet",
                label:
                  row.vatNet >= 0 ? "Netto (Kurang Bayar)" : "Netto (Lebih Bayar)",
                color: row.vatNet >= 0 ? "chart-4" : "positive",
                value: rupiah(Math.abs(row.vatNet)),
              },
            ]
          }}
        />
      </BarChart>
    </div>
  )
}

export function StockCategoryBarChart({
  categories,
}: {
  categories: OwnerStockCategory[]
}) {
  const rows = categories.map((cat) => ({
    label: itemCategoryLabels[cat.category] ?? cat.category,
    value: Number(cat.estimated_value),
    skuCount: cat.sku_count,
    uomText: cat.uoms
      .map((entry) => `${formatQty(entry.qty)} ${entry.uom}`)
      .join(" · "),
  }))

  if (rows.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">
        Belum ada saldo stok positif lintas PT.
      </p>
    )
  }

  return (
    <BarChart
      aria-label="Estimasi nilai stok per kategori lintas PT"
      barGap={0.3}
      data={rows}
      formatValue={(v) => rupiah(v)}
      height={Math.max(220, rows.length * 34)}
      locale="id-ID"
      orientation="horizontal"
      xDataKey="label"
    >
      <ChartGrid horizontal={false} vertical />
      <BarYAxis showAllLabels />
      <BarXAxis formatValue={shortRupiah} numTicks={4} />
      <Bar
        color="chart-1"
        dataKey="value"
        lineCap={6}
        name="Estimasi Nilai Stok"
      />
      <ChartTooltip
        rows={(point) => {
          const row = rows[point.index]
          if (!row) return point.rows
          return [
            {
              key: "value",
              label: "Estimasi Nilai",
              color: "chart-1",
              value: rupiah(row.value),
            },
            {
              key: "qty",
              label: `Volume (${row.skuCount} SKU)`,
              color: "comparison",
              value: row.uomText || "-",
            },
          ]
        }}
      />
    </BarChart>
  )
}