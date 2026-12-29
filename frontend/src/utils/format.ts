import { format, isValid, parseISO } from "date-fns"

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
})

export function parseIsoDate(value: string | null | undefined): Date | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = parseISO(trimmed)
  return isValid(parsed) ? parsed : null
}

export function rupiah(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return "-"
  if (typeof value === "number") {
    return Number.isFinite(value) ? currency.format(value) : "-"
  }
  const trimmed = String(value).trim()
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return "-"
  return currency.format(trimmed as `${number}`)
}

export function tanggal(value: string | null | undefined, fallback = "-") {
  const parsed = parseIsoDate(value)
  return parsed ? format(parsed, "d MMM yyyy") : fallback
}

export function tanggalWaktu(
  value: string | null | undefined,
  fallback = "-"
) {
  if (typeof value !== "string") return fallback
  const trimmed = value.trim()
  if (!trimmed) return fallback
  const normalized = trimmed.includes("T")
    ? trimmed
    : trimmed.replace(" ", "T")
  const parsed = parseISO(normalized)
  return isValid(parsed) ? format(parsed, "d MMM yyyy, HH:mm") : fallback
}

export function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date()
  )
}

const unitLabels: Record<string, string> = {
  Sak: "Sak",
  Kg: "Kg",
  Box: "Box",
  Ekor: "Ekor",
  Pcs: "Pcs",
  Trip: "Trip",
}

export function unitLabel(code: string) {
  return unitLabels[code] ?? code
}

export const statusLabels: Record<string, string> = {
  DRAFT: "Draft",
  OPEN: "Open",
  DELIVERED: "Delivered",
  PENDING_INVOICE: "Pending invoice",
  INVOICED: "Invoiced",
  RETURNED: "Returned",
  SUBMITTED: "Awaiting approval",
  PENDING_APPROVAL: "Awaiting approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  PARTIAL_RECEIVED: "Partially received",
  RECEIVED: "Received in full",
  CONVERTED: "Converted to PO",
  UNPAID: "Unpaid",
  PARTIAL: "Partially paid",
  PAID: "Paid",
}

export const auditActionLabels: Record<string, string> = {
  CREATED: "Draft created",
  REVISED: "Order revised",
  SUBMITTED: "Submitted for approval",
  APPROVAL_RECORDED: "Approval step recorded",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  PARTIAL_RECEIVED: "Goods partially received",
  RECEIVED: "Goods received in full",
  ADVANCE_PAYMENT: "Advance / DP payment recorded",
}

export const itemCategoryLabels: Record<string, string> = {
  FEED: "Feed",
  DOC: "DOC",
  OVK: "OVK / Vaccine",
  LIVE_BIRD: "Live Bird",
  SBB_SBL: "SBB / SBL",
  PACKAGING: "Packaging",
  LOGISTICS: "Logistics",
  OTHER: "Other",
}

export const paymentMethodLabels: Record<string, string> = {
  TRANSFER: "Bank transfer",
  CASH: "Cash",
  GIRO: "Giro",
}

export const productLabels: Record<string, string> = {
  LIVE_BIRD: "Live Bird",
  SBB: "SBB (Sudah Bersih Bulu)",
  SBL: "SBL (Sudah Bersih Lengkap)",
  OTHER: "Other",
}

export const roleLabels: Record<string, string> = {
  OWNER: "Owner",
  SUPERADMIN: "Superadmin",
  ADMIN: "Admin",
  FINANCE_HOLDING: "Finance Holding",
  ADMIN_UNIT: "Admin Unit",
  APPROVER: "Approver",
}
