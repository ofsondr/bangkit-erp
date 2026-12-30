import { format, isValid, parseISO } from "date-fns"
import { id as idLocale } from "date-fns/locale"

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
  return parsed ? format(parsed, "d MMM yyyy", { locale: idLocale }) : fallback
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
  return isValid(parsed)
    ? format(parsed, "d MMM yyyy, HH:mm", { locale: idLocale })
    : fallback
}

export function formatPeriod(
  value: string | null | undefined,
  short = false,
  fallback = "-"
) {
  if (typeof value !== "string") return fallback
  const trimmed = value.trim()
  const match = /^(\d{4})-(\d{2})/.exec(trimmed)
  if (!match) return trimmed || fallback
  const parsed = parseISO(`${match[1]}-${match[2]}-01`)
  if (!isValid(parsed)) return trimmed
  return format(parsed, short ? "MMM yyyy" : "MMMM yyyy", { locale: idLocale })
}

export function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date()
  )
}

const UPPERCASE_ACRONYMS = new Set([
  "AR",
  "AP",
  "PO",
  "SO",
  "DO",
  "GR",
  "PR",
  "RT",
  "RC",
  "PT",
  "PKP",
  "PPN",
  "DPP",
  "DOC",
  "OVK",
  "RPA",
  "SBB",
  "SBL",
  "SKU",
  "SOP",
  "COD",
  "TOP",
  "DP",
  "QC",
  "POC",
  "GL",
  "HPP",
  "COGS",
  "UUID",
  "CSV",
  "PDF",
  "WA",
  "WH",
  "ID",
  "BMU",
  "BSSP",
  "GSS",
  "MMM",
])

function formatCodeWord(word: string): string {
  if (!word) return ""
  const upper = word.toUpperCase()
  if (UPPERCASE_ACRONYMS.has(upper)) return upper
  const acronymWithDigits = /^([A-Z]+)(\d+)$/.exec(upper)
  if (acronymWithDigits && UPPERCASE_ACRONYMS.has(acronymWithDigits[1])) {
    return upper
  }
  if (/^\d+$/.test(word)) return word
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

export function formatCodeLabel(value: string | null | undefined): string {
  if (typeof value !== "string") return ""
  const trimmed = value.trim()
  if (!trimmed) return ""
  const hasUnderscore = trimmed.includes("_")
  const isAllCapsCode = /^[A-Z0-9-]+$/.test(trimmed) && /[A-Z]/.test(trimmed)
  if (!hasUnderscore && !isAllCapsCode) return trimmed
  return trimmed
    .split(/_+/)
    .filter(Boolean)
    .map((segment) => segment.split("-").map(formatCodeWord).join("-"))
    .join(" ")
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
  return unitLabels[code] ?? formatCodeLabel(code)
}

export const statusLabels: Record<string, string> = {
  DRAFT: "Draf",
  DITERIMA: "Diterima",
  VALIDASI: "Tervalidasi",
  TERKONVERSI: "Jadi Sales Order",
  DITOLAK: "Ditolak",
  OPEN: "Terbuka",
  DELIVERED: "Terkirim",
  PENDING_INVOICE: "Belum Ditagih",
  INVOICED: "Sudah Ditagih",
  RETURNED: "Diretur",
  SUBMITTED: "Menunggu Persetujuan",
  PENDING_APPROVAL: "Menunggu Persetujuan",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  CANCELLED: "Dibatalkan",
  PARTIAL_RECEIVED: "Diterima Sebagian",
  RECEIVED: "Diterima Lengkap",
  CONVERTED: "Dikonversi ke PO",
  UNPAID: "Belum Dibayar",
  PARTIAL: "Dibayar Sebagian",
  PAID: "Lunas",
}

export const auditActionLabels: Record<string, string> = {
  CREATED: "Draf dibuat",
  REVISED: "Pesanan direvisi",
  SUBMITTED: "Diajukan untuk persetujuan",
  APPROVAL_RECORDED: "Tahap persetujuan dicatat",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  CANCELLED: "Dibatalkan",
  PARTIAL_RECEIVED: "Barang diterima sebagian",
  RECEIVED: "Barang diterima lengkap",
  ADVANCE_PAYMENT: "Uang muka (DP) dicatat",
}

export const itemCategoryLabels: Record<string, string> = {
  FEED: "Pakan",
  DOC: "DOC",
  OVK: "OVK / Vaksin",
  LIVE_BIRD: "Live Bird",
  SBB_SBL: "SBB / SBL",
  PACKAGING: "Kemasan",
  LOGISTICS: "Logistik",
  OTHER: "Lainnya",
}

export const paymentMethodLabels: Record<string, string> = {
  TRANSFER: "Transfer Bank",
  CASH: "Tunai",
  GIRO: "Giro",
}

export const productLabels: Record<string, string> = {
  LIVE_BIRD: "Live Bird",
  SBB: "SBB (Sudah Bersih Bulu)",
  SBL: "SBL (Sudah Bersih Lengkap)",
  OTHER: "Lainnya",
}

export const roleLabels: Record<string, string> = {
  OWNER: "Owner",
  SUPERADMIN: "Superadmin",
  ADMIN: "Admin",
  FINANCE_HOLDING: "Finance Holding",
  ADMIN_UNIT: "Admin Unit",
  APPROVER: "Approver",
}
