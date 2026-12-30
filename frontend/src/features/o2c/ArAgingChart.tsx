import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts"
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import { rupiah } from "@/utils/format"

const agingChartConfig = {
  amount: {
    label: "Sisa Piutang (AR)",
    color: "var(--color-primary)",
  },
} satisfies ChartConfig

function shortRupiah(value: number) {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}M`
  if (value >= 1_000_000) return `${Math.round(value / 1_000_000)}Jt`
  if (value >= 1_000) return `${Math.round(value / 1_000)}Rb`
  return String(value)
}

export type ArAgingChartPoint = {
  label: string
  amount: number
  color: string
}

export function ArAgingChart({ data }: { data: ArAgingChartPoint[] }) {
  return (
    <ChartContainer config={agingChartConfig} className="h-52 w-full">
      <BarChart data={data} accessibilityLayer>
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
            <ChartTooltipContent formatter={(value) => rupiah(Number(value))} />
          }
        />
        <Bar dataKey="amount" maxBarSize={64} radius={[6, 6, 0, 0]}>
          {data.map((entry) => (
            <Cell key={entry.label} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}
