import { useQuery } from "@tanstack/react-query"
import { getData } from "@/lib/api"

export type OwnerUomSummary = {
  uom: string
  qty: string
}

export type OwnerUnitSummary = {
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
  stock_uom_summary: OwnerUomSummary[]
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

export type OwnerMonthlyTrendPoint = {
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

export type OwnerStockCategory = {
  category: string
  sku_count: number
  estimated_value: string
  uoms: OwnerUomSummary[]
}

export type OwnerLowStockPosition = {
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

export type OwnerTopStockItem = {
  item_id: number
  sku: string
  name: string
  category: string
  uom: string
  total_qty: string
  estimated_value: string
  units: { code: string; qty: string }[]
}

export type OwnerDashboardResponse = {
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
  units: OwnerUnitSummary[]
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
  monthly_trend: OwnerMonthlyTrendPoint[]
  stock: {
    by_category: OwnerStockCategory[]
    low_stock_positions: OwnerLowStockPosition[]
    top_value_items: OwnerTopStockItem[]
  }
}

export function useOwnerDashboard(period: string) {
  return useQuery({
    queryKey: ["dashboard-owner", period],
    queryFn: ({ signal }) =>
      getData<OwnerDashboardResponse>("/dashboard/owner", signal, { period }),
  })
}

const MONTH_NAMES_ID = [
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
] as const

const MONTH_SHORT_ID = [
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
] as const

export function formatPeriodLabel(period: string, short = false): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period)
  if (!match) return period
  const year = match[1]
  const monthIdx = Number(match[2]) - 1
  const table = short ? MONTH_SHORT_ID : MONTH_NAMES_ID
  const label = table[monthIdx]
  return label ? `${label} ${year}` : period
}

export function shortRupiah(value: number): string {
  const abs = Math.abs(value)
  const sign = value < 0 ? "-" : ""
  if (abs >= 1_000_000_000) {
    const num = abs / 1_000_000_000
    return `${sign}${num >= 10 ? num.toFixed(0) : num.toFixed(1)}M`
  }
  if (abs >= 1_000_000) {
    const num = abs / 1_000_000
    return `${sign}${num >= 100 ? Math.round(num) : num >= 10 ? num.toFixed(0) : num.toFixed(1)}Jt`
  }
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}Rb`
  return `${sign}${Math.round(abs)}`
}

const qtyFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
})

export function formatQty(value: string | number): string {
  const num = Number(value)
  return Number.isFinite(num) ? qtyFormatter.format(num) : "-"
}

export function unitTypeLabel(type: string): string {
  switch (type) {
    case "FARM":
      return "Peternakan"
    case "RPA":
      return "RPA / Potong"
    case "DISTRIBUTION":
      return "Distribusi"
    default:
      return type
  }
}