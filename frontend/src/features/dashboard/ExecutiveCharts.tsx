import { useQuery } from "@tanstack/react-query"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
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
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import { Skeleton } from "@/components/ui/skeleton"
import { getData } from "@/lib/api"
import { rupiah } from "@/utils/format"

type SummaryResponse = {
  month_label: string
  spend_by_unit: {
    business_unit_id: number
    code: string
    name: string
    external: string
    intercompany: string
  }[]
  top_external_vendors: {
    id: number
    name: string
    invoiced_total: string
    outstanding_total: string
  }[]
}

const unitSpendConfig = {
  external: {
    label: "Eksternal (Real Cash Out)",
    color: "var(--color-primary)",
  },
  intercompany: {
    label: "Intercompany",
    color: "var(--color-intercompany)",
  },
} satisfies ChartConfig

const vendorConfig = {
  invoiced: {
    label: "Total Ditagihkan",
    color: "var(--color-primary)",
  },
} satisfies ChartConfig

function shortRupiah(value: number) {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}M`
  if (value >= 1_000_000) return `${Math.round(value / 1_000_000)}Jt`
  if (value >= 1_000) return `${Math.round(value / 1_000)}Rb`
  return String(value)
}

export function ExecutiveCharts() {
  const query = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: ({ signal }) =>
      getData<SummaryResponse>("/dashboard/summary", signal),
  })

  if (query.isPending) {
    return (
      <div className="grid gap-6 lg:grid-cols-2" aria-busy="true">
        <Card>
          <CardHeader>
            <CardTitle>Belanja PO disetujui per PT</CardTitle>
            <CardDescription>Memuat data belanja PO…</CardDescription>
          </CardHeader>
          <CardContent>
            <Skeleton className="h-52 w-full rounded-lg" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>5 vendor eksternal terbesar</CardTitle>
            <CardDescription>Memuat peringkat vendor…</CardDescription>
          </CardHeader>
          <CardContent>
            <Skeleton className="h-52 w-full rounded-lg" />
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!query.data) return null

  const unitData = query.data.spend_by_unit.map((row) => ({
    code: row.code,
    external: Number(row.external),
    intercompany: Number(row.intercompany),
  }))

  const vendorData = query.data.top_external_vendors.map((row) => ({
    name: row.name.length > 22 ? row.name.slice(0, 21) + "…" : row.name,
    invoiced: Number(row.invoiced_total),
  }))

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Belanja PO disetujui per PT</CardTitle>
          <CardDescription>
            {query.data.month_label} · Eksternal vs Intercompany
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={unitSpendConfig} className="h-56 w-full">
            <BarChart data={unitData} accessibilityLayer>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="code"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={52}
                tickFormatter={(v: number) => shortRupiah(v)}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value) => rupiah(Number(value))}
                  />
                }
              />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar
                dataKey="external"
                fill="var(--color-external)"
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="intercompany"
                fill="var(--color-intercompany)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>5 vendor eksternal terbesar</CardTitle>
          <CardDescription>
            Vendor eksternal dengan total tagihan tertinggi
          </CardDescription>
        </CardHeader>
        <CardContent>
          {vendorData.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              Belum ada tagihan vendor eksternal yang tercatat.
            </p>
          ) : (
            <ChartContainer config={vendorConfig} className="h-56 w-full">
              <BarChart
                data={vendorData}
                layout="vertical"
                margin={{ left: 8, right: 12 }}
                accessibilityLayer
              >
                <CartesianGrid horizontal={false} />
                <YAxis
                  dataKey="name"
                  type="category"
                  tickLine={false}
                  axisLine={false}
                  width={136}
                />
                <XAxis
                  type="number"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => shortRupiah(v)}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(value) => rupiah(Number(value))}
                    />
                  }
                />
                <Bar
                  dataKey="invoiced"
                  fill="var(--color-invoiced)"
                  radius={[0, 4, 4, 0]}
                />
              </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
