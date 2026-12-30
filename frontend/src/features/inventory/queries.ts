import { useMemo } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { errorMessage, getData, postData } from "@/lib/api"
import { hasFullAccess, type Role } from "@/lib/session"
import {
  formatCodeLabel,
  roleLabels,
  tanggal,
  tanggalWaktu,
} from "@/utils/format"
import { useMasterData } from "@/features/master-data/queries"
import {
  type Paginated,
  paginatedItems,
  paginatedMeta,
} from "@/features/o2c/queries"

export type StockBalance = {
  business_unit_id: number
  site: string
  warehouse: string
  item_id: number
  uom: string
  balance: string | number
  reserved_qty?: string | number
  available_qty?: string | number
}

export type StockBalanceRow = StockBalance & {
  id: string
}

export type StockAdjustmentType =
  | "OPENING_BALANCE"
  | "ADJUSTMENT_IN"
  | "ADJUSTMENT_OUT"

export type StockMovementKind =
  | "PO_RECEIPT"
  | "SO_DELIVERY"
  | "SO_RETURN"
  | "TRANSFER_OUT"
  | "TRANSFER_IN"
  | StockAdjustmentType

export type StockMovement = {
  business_unit_id: number
  site: string
  warehouse: string
  item_id: number
  uom: string
  qty: string | number
  kind: StockMovementKind
  document_id: number
  line_id: number
  movement_date: string
  reason?: string | null
  created_by?: number | null
  created_by_name?: string | null
  recorded_at?: string | null
}

export type StockMovementRow = StockMovement & {
  id: string
}

export type StockAdjustmentStatus =
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"

export type StockAdjustment = {
  id: number
  business_unit_id: number
  business_unit_code: string
  business_unit_name: string
  type: StockAdjustmentType
  status: StockAdjustmentStatus
  site: string
  warehouse: string
  item_id: number
  sku: string
  item_name: string
  uom: string
  qty: string | number
  before_balance: string | number
  after_balance: string | number
  date: string
  reason: string
  reference: string
  created_by: number
  created_by_name: string
  created_by_email: string
  created_by_role: Role
  approved_by?: number | null
  approved_by_name?: string | null
  approved_at?: string | null
  rejected_by?: number | null
  rejected_by_name?: string | null
  rejected_at?: string | null
  rejection_reason?: string | null
  created_at: string
  updated_at: string
}

export type StockAdjustmentSummary = {
  total_count: number
  pending_count?: number
  approved_count?: number
  rejected_count?: number
  opening_balance_count: number
  adjustment_in_count: number
  adjustment_out_count: number
  total_in_qty: string | null
  total_out_qty: string | null
  by_uom: { uom: string; total_in_qty: string; total_out_qty: string }[]
}

export type StockAdjustmentListResponse = Paginated<StockAdjustment> & {
  summary?: StockAdjustmentSummary
}

export type StockAdjustmentPayload = {
  target_unit_id?: number
  reference: string
  type: StockAdjustmentType
  site: string
  warehouse: string
  item_id: number
  uom: string
  qty: string
  date: string
  reason: string
}

export type StockTransferPayload = {
  reference: string
  from_site: string
  from_warehouse: string
  to_site: string
  to_warehouse: string
  destination_unit_id: number
  item_id: number
  uom: string
  qty: string
}

export type StockTransferResponse = {
  id: number
}

export type ClosingEntryKind =
  | "AR_INVOICE"
  | "AR_CREDIT_NOTE"
  | "AR_RECEIPT"
  | "AP_INVOICE"
  | "AP_PAYMENT"

export type ClosingTotal = {
  kind: ClosingEntryKind
  debit: string
  credit: string
  amount: string | number
}

export type ClosingEntry = {
  business_unit_id: number
  entry_date: string
  kind: ClosingEntryKind
  document_id: number
  debit: string
  credit: string
  amount: string | number
}

export type ClosingEntryRow = ClosingEntry & {
  id: string
}

export type ClosingVatSummary = {
  output: string
  input_creditable: string
  input_total: string
  net: string
  unclassified_invoices: number
}

export type ClosingReportResponse = {
  period: string
  closure?: {
    business_unit_id: number
    period: string
    closed_by: number
    closed_by_name?: string | null
    closed_at: string
    notes?: string | null
  } | null
  vat?: ClosingVatSummary
  totals: ClosingTotal[]
  entries: Paginated<ClosingEntry>
}

export function canTransferStock(role: Role) {
  return hasFullAccess(role) || role === "ADMIN_UNIT"
}

export function canAdjustStock(role: Role) {
  return hasFullAccess(role) || role === "ADMIN_UNIT"
}

export function canApproveStockAdjustment(role: Role) {
  return hasFullAccess(role) || role === "APPROVER"
}

export function canCrossUnitTransfer(role: Role) {
  return hasFullAccess(role)
}

export function parseNumeric(value: string | number | null | undefined): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0
  if (typeof value !== "string") return 0
  const parsed = Number(value.trim())
  return Number.isFinite(parsed) ? parsed : 0
}

const qtyFormatter = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

export function formatQty(value: string | number | null | undefined) {
  const num = parseNumeric(value)
  return qtyFormatter.format(num)
}

export function formatSignedQty(value: string | number | null | undefined) {
  const num = parseNumeric(value)
  if (num > 0) return `+${qtyFormatter.format(num)}`
  if (num < 0) return `-${qtyFormatter.format(Math.abs(num))}`
  return "0"
}

function normalizeIsoTimestamp(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T")
}

export function formatInventoryTimestamp(
  date: string | null | undefined,
  recordedAt?: string | null | undefined
): { label: string; title?: string } {
  const normalizedDate = normalizeIsoTimestamp(date)
  const normalizedRecordedAt = normalizeIsoTimestamp(recordedAt)
  const effectiveDate = tanggal(normalizedDate)
  const recordedDateTime = tanggalWaktu(recordedAt)
  const recordedDate = tanggal(normalizedRecordedAt)

  if (
    recordedDateTime !== "-" &&
    (effectiveDate === "-" || effectiveDate === recordedDate)
  ) {
    return {
      label: recordedDateTime,
      title: recordedDateTime,
    }
  }

  if (effectiveDate !== "-" && recordedDateTime !== "-") {
    return {
      label: effectiveDate,
      title: `Tanggal transaksi: ${effectiveDate} · Dicatat: ${recordedDateTime}`,
    }
  }

  const fallback = effectiveDate !== "-" ? effectiveDate : recordedDateTime
  return {
    label: fallback,
    title: fallback !== "-" ? fallback : undefined,
  }
}

function normalizeLocationKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s_-]+/g, " ")
    .trim()
}

export function formatInventoryLocation(
  site: string | null | undefined,
  warehouse: string | null | undefined
): { primary: string; secondary: string | null; title?: string } {
  const siteLabel = formatCodeLabel(site)
  const warehouseLabel = formatCodeLabel(warehouse)

  if (
    siteLabel &&
    warehouseLabel &&
    normalizeLocationKey(siteLabel) === normalizeLocationKey(warehouseLabel)
  ) {
    return {
      primary: siteLabel,
      secondary: null,
      title: `Site & Gudang: ${siteLabel}`,
    }
  }

  if (siteLabel && warehouseLabel) {
    return {
      primary: siteLabel,
      secondary: warehouseLabel,
      title: `Site: ${siteLabel} · Gudang: ${warehouseLabel}`,
    }
  }

  if (siteLabel) {
    return {
      primary: siteLabel,
      secondary: null,
      title: `Site: ${siteLabel}`,
    }
  }

  if (warehouseLabel) {
    return {
      primary: warehouseLabel,
      secondary: null,
      title: `Gudang: ${warehouseLabel}`,
    }
  }

  return {
    primary: "-",
    secondary: null,
  }
}

export function formatAuditUser(
  name: string | null | undefined,
  role?: Role | null | undefined
): { label: string; title?: string } {
  const cleanName = typeof name === "string" ? name.trim() : ""
  const roleLabel = role ? (roleLabels[role] ?? formatCodeLabel(role)) : ""

  if (!cleanName) {
    const fallback = roleLabel || "-"
    return {
      label: fallback,
      title: fallback !== "-" ? fallback : undefined,
    }
  }

  const normalizedName = normalizeLocationKey(cleanName)
  const normalizedRole = normalizeLocationKey(roleLabel)
  const isRoleRedundant =
    !normalizedRole ||
    normalizedName === normalizedRole ||
    normalizedName.includes(normalizedRole) ||
    normalizedRole.includes(normalizedName)

  return {
    label: cleanName,
    title: isRoleRedundant ? cleanName : `${cleanName} · ${roleLabel}`,
  }
}

export function generateUuid(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function useInventoryBalances(unit: number, page = 1, enabled = true) {
  return useQuery({
    queryKey: ["unit", unit, "inventory", "balances", page],
    queryFn: ({ signal }) =>
      getData<Paginated<StockBalance>>(
        "/inventory/balances",
        signal,
        { page },
        unit
      ),
    enabled,
  })
}

export function useInventoryMovements(unit: number, page = 1, enabled = true) {
  return useQuery({
    queryKey: ["unit", unit, "inventory", "movements", page],
    queryFn: ({ signal }) =>
      getData<Paginated<StockMovement>>(
        "/inventory/movements",
        signal,
        { page },
        unit
      ),
    enabled,
  })
}

export function useStockAdjustments(
  unit: number,
  params: {
    page?: number
    type?: string
    status?: string
    site?: string
    search?: string
  } = {},
  enabled = true
) {
  const page = params.page ?? 1
  const type = params.type && params.type !== "all" ? params.type : undefined
  const status = params.status && params.status !== "all" ? params.status : undefined
  const site = params.site && params.site !== "all" ? params.site : undefined
  const search = params.search?.trim() ? params.search.trim() : undefined

  return useQuery({
    queryKey: [
      "unit",
      unit,
      "inventory",
      "adjustments",
      page,
      type ?? "all",
      status ?? "all",
      site ?? "all",
      search ?? "",
    ],
    queryFn: ({ signal }) =>
      getData<StockAdjustmentListResponse>(
        "/inventory/adjustments",
        signal,
        { page, type, status, site, search },
        unit
      ),
    enabled,
  })
}

export function useTransitionStockAdjustment(unit: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      action,
      reason,
    }: {
      id: number
      action: "approve" | "reject"
      reason?: string
    }) =>
      postData<StockAdjustment>(
        `/inventory/adjustments/${id}/transition`,
        reason ? { action, reason } : { action },
        unit
      ),
    onSuccess: async (result) => {
      toast.success(
        result.status === "APPROVED"
          ? `Penyesuaian stok #${result.id} disetujui dan saldo gudang diperbarui`
          : `Penyesuaian stok #${result.id} ditolak`
      )
      await Promise.all([
        client.invalidateQueries({
          predicate: ({ queryKey }) =>
            queryKey[0] === "unit" &&
            queryKey[1] === unit &&
            queryKey[2] === "inventory",
        }),
        client.invalidateQueries({
          queryKey: ["dashboard-owner"],
        }),
      ])
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}

export function useCreateStockAdjustment(unit: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ target_unit_id, ...body }: StockAdjustmentPayload) =>
      postData<StockAdjustment>(
        "/inventory/adjustments",
        body,
        target_unit_id ?? unit
      ),
    onSuccess: async (result, payload) => {
      const targetUnit = payload.target_unit_id ?? unit
      const label =
        result.type === "OPENING_BALANCE"
          ? "Saldo awal"
          : result.type === "ADJUSTMENT_IN"
            ? "Penyesuaian tambah"
            : "Penyesuaian kurang"
      toast.success(
        `${label} #${result.id} dicatat (${formatSignedQty(result.qty)} ${result.uom})`
      )
      const affectedUnits = new Set([unit, targetUnit])
      await Promise.all([
        client.invalidateQueries({
          predicate: ({ queryKey }) =>
            queryKey[0] === "unit" &&
            typeof queryKey[1] === "number" &&
            affectedUnits.has(queryKey[1]) &&
            queryKey[2] === "inventory",
        }),
        client.invalidateQueries({
          queryKey: ["dashboard-owner"],
        }),
      ])
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}

export function useClosePeriod(unit: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (period: string) =>
      postData("/closing/periods", { period }, unit),
    onSuccess: async () => {
      toast.success("Periode pembukuan berhasil ditutup dan dikunci")
      await client.invalidateQueries({ queryKey: ["unit", unit, "closing"] })
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}

export function useClosingReport(
  unit: number,
  period: string,
  page = 1,
  enabled = true
) {
  return useQuery({
    queryKey: ["unit", unit, "closing", "report", period, page],
    queryFn: ({ signal }) =>
      getData<ClosingReportResponse>(
        "/closing/report",
        signal,
        { period, page },
        unit
      ),
    enabled: enabled && /^\d{4}-\d{2}$/.test(period),
  })
}

export function useCreateStockTransfer(unit: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (payload: StockTransferPayload) =>
      postData<StockTransferResponse>("/inventory/transfers", payload, unit),
    onSuccess: async (result, payload) => {
      toast.success(`Transfer stok #${result.id} berhasil dicatat`)
      const affectedUnits = new Set([unit, payload.destination_unit_id])
      await client.invalidateQueries({
        predicate: ({ queryKey }) =>
          queryKey[0] === "unit" &&
          typeof queryKey[1] === "number" &&
          affectedUnits.has(queryKey[1]) &&
          queryKey[2] === "inventory",
      })
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}

export function useInventoryItemLookup(unit: number, enabled = true) {
  const master = useMasterData(unit, enabled)

  const itemById = useMemo(() => {
    const map = new Map<
      number,
      { id: number; sku: string; name: string; default_uom: string }
    >()
    for (const item of master.data?.items ?? []) {
      map.set(item.id, item)
    }
    return map
  }, [master.data?.items])

  function itemName(itemId: number) {
    return itemById.get(itemId)?.name ?? `Item #${itemId}`
  }

  function itemSku(itemId: number) {
    return itemById.get(itemId)?.sku ?? null
  }

  return {
    master,
    items: master.data?.items ?? [],
    itemById,
    itemName,
    itemSku,
  }
}

export type InventoryUomOption = {
  uom: string
  balance_rows: number
  total_balance: number
  positive_balance: number
}

export type InventoryAnalyticsSummary = {
  total_locations: number
  total_items: number
  balance_rows: number
  positive_rows: number
  zero_rows: number
  negative_rows: number
  movements_count: number
  total_in: number
  total_out: number
  net_change: number
  period_days: number
  granularity: "day" | "week"
  since: string | null
  as_of: string
  active_uom: string | null
  available_uoms: InventoryUomOption[]
}

export type InventoryItemStockPoint = {
  item_id: number
  sku: string
  item_name: string
  category: string
  uom: string
  balance: number
  locations_count: number
  negative_locations: number
}

export type InventoryWarehouseStockPoint = {
  location_key: string
  site: string
  warehouse: string
  label: string
  total_balance: number
  positive_balance: number
  item_count: number
  row_count: number
  positive_rows: number
  negative_rows: number
}

export type InventoryMovementTrendPoint = {
  date: string
  inbound: number
  outbound: number
  net: number
  cumulative: number
  po_receipt: number
  so_delivery: number
  so_return: number
  transfer_in: number
  transfer_out: number
  opening_balance?: number
  adjustment_in?: number
  adjustment_out?: number
}

export type InventoryMovementKindPoint = {
  kind: StockMovementKind
  count: number
  total_qty: number
}

export type InventorySankeyNode = {
  name: string
  category?: string
  color?:
    | "chart-1"
    | "chart-2"
    | "chart-3"
    | "chart-4"
    | "chart-5"
    | "chart-6"
    | "positive"
    | "negative"
}

export type InventorySankeyLink = {
  source: string
  target: string
  value: number
}

export type InventoryNegativeItem = {
  site: string
  warehouse: string
  item_id: number
  sku: string
  item_name: string
  uom: string
  balance: number
}

export type InventoryAnalyticsResponse = {
  summary: InventoryAnalyticsSummary
  stock_by_item: InventoryItemStockPoint[]
  stock_by_warehouse: InventoryWarehouseStockPoint[]
  movement_trend: InventoryMovementTrendPoint[]
  movement_by_kind: InventoryMovementKindPoint[]
  flow_sankey: {
    nodes: InventorySankeyNode[]
    links: InventorySankeyLink[]
  }
  negative_items: InventoryNegativeItem[]
}

export function useInventoryAnalytics(
  unit: number,
  days = 90,
  uom = "all",
  enabled = true
) {
  return useQuery({
    queryKey: ["unit", unit, "inventory", "analytics", days, uom],
    queryFn: ({ signal }) =>
      getData<InventoryAnalyticsResponse>(
        "/inventory/analytics",
        signal,
        {
          days,
          uom: uom && uom !== "all" ? uom : undefined,
        },
        unit
      ),
    enabled,
  })
}

export { paginatedItems, paginatedMeta }
