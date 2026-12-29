export const VAT_CODES = [
  "STANDARD",
  "LUXURY",
  "EXEMPT",
  "OUTSIDE_SCOPE",
] as const

export type VatCode = (typeof VAT_CODES)[number]

export type VatCodeMeta = {
  code: VatCode
  label: string
  shortLabel: string
  rateLabel: string
  description: string
  badgeVariant: "secondary" | "warning" | "success" | "outline"
}

export const VAT_CODE_META: Record<VatCode, VatCodeMeta> = {
  STANDARD: {
    code: "STANDARD",
    label: "PPN Umum (11% efektif)",
    shortLabel: "PPN 11%",
    rateLabel: "12% × DPP 11/12 (efektif 11%)",
    description:
      "Tarif 12% atas DPP Nilai Lain sebesar 11/12 dari harga jual, setara 11% efektif.",
    badgeVariant: "secondary",
  },
  LUXURY: {
    code: "LUXURY",
    label: "PPN Barang Mewah (12%)",
    shortLabel: "PPN 12%",
    rateLabel: "12% × DPP penuh",
    description:
      "Tarif 12% atas DPP penuh (100% harga jual) untuk barang kena pajak tergolong mewah.",
    badgeVariant: "warning",
  },
  EXEMPT: {
    code: "EXEMPT",
    label: "PPN Dibebaskan (0%)",
    shortLabel: "Dibebaskan",
    rateLabel: "0% (Dibebaskan)",
    description:
      "Fasilitas PPN dibebaskan untuk pakan ternak, DOC, dan unggas hidup (verifikasi klasifikasi per SKU).",
    badgeVariant: "success",
  },
  OUTSIDE_SCOPE: {
    code: "OUTSIDE_SCOPE",
    label: "Bukan Objek PPN",
    shortLabel: "Non-Objek",
    rateLabel: "Non-Objek (DPP Rp 0)",
    description:
      "Transaksi di luar cakupan objek PPN sehingga DPP dan PPN bernilai Rp 0.",
    badgeVariant: "outline",
  },
}

export const VAT_OPTIONS: { value: VatCode; label: string }[] = VAT_CODES.map(
  (code) => ({
    value: code,
    label: VAT_CODE_META[code].label,
  })
)

export const POULTRY_EXEMPT_DEFAULT_CATEGORIES = new Set([
  "FEED",
  "DOC",
  "LIVE_BIRD",
])

export const POULTRY_VERIFICATION_CATEGORIES = new Set([
  "FEED",
  "DOC",
  "LIVE_BIRD",
  "SBB_SBL",
])

export const POULTRY_EXEMPT_SKU_NOTE =
  "Klasifikasi PPN dibebaskan untuk pakan, DOC, dan unggas hidup bersifat default operasional. Pastikan status pajak per SKU (termasuk suplemen, olahan, atau jasa terkait) telah diverifikasi tim pajak."

export function isVatCode(value: string | null | undefined): value is VatCode {
  return (
    typeof value === "string" &&
    (VAT_CODES as readonly string[]).includes(value)
  )
}

export function defaultItemTaxCode(item?: {
  tax_code?: string | null
  category?: string | null
}): VatCode {
  if (isVatCode(item?.tax_code)) return item.tax_code
  if (item?.category && POULTRY_EXEMPT_DEFAULT_CATEGORIES.has(item.category)) {
    return "EXEMPT"
  }
  return "STANDARD"
}

export function needsSkuVerificationNote(
  code?: string | null,
  category?: string | null
): boolean {
  return (
    code === "EXEMPT" ||
    Boolean(category && POULTRY_VERIFICATION_CATEGORIES.has(category))
  )
}

export function parseDecimalToCents(value: string | number | null | undefined): bigint {
  if (value === null || value === undefined || value === "") return 0n
  const normalized =
    typeof value === "number"
      ? value.toFixed(2)
      : String(value).trim().replace(",", ".")
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return 0n
  const negative = normalized.startsWith("-")
  const unsigned = negative ? normalized.slice(1) : normalized
  const [whole, fraction = ""] = unsigned.split(".")
  const cents = BigInt(whole || "0") * 100n + BigInt((fraction + "00").slice(0, 2))
  return negative ? -cents : cents
}

export function centsToDecimalString(cents: bigint): string {
  const negative = cents < 0n
  const abs = negative ? -cents : cents
  return `${negative ? "-" : ""}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`
}

/**
 * Exact BigInt mirror of App\Services\IndonesianVat::amounts().
 * - STANDARD: DPP = round_half_up(subtotal * 11 / 12), PPN = round_half_up(subtotal * 0.11)
 * - LUXURY:   DPP = subtotal, PPN = round_half_up(subtotal * 0.12)
 * - EXEMPT:   DPP = subtotal, PPN = 0
 * - OUTSIDE_SCOPE: DPP = 0, PPN = 0
 */
export function computeVatCents(subtotalCents: bigint, code: VatCode): {
  subtotalCents: bigint
  dppCents: bigint
  taxCents: bigint
  grossCents: bigint
} {
  const net = subtotalCents > 0n ? subtotalCents : 0n
  if (code === "STANDARD") {
    const dppCents = (net * 11n + 6n) / 12n
    const taxCents = (net * 11n + 50n) / 100n
    return { subtotalCents: net, dppCents, taxCents, grossCents: net + taxCents }
  }
  if (code === "LUXURY") {
    const taxCents = (net * 12n + 50n) / 100n
    return { subtotalCents: net, dppCents: net, taxCents, grossCents: net + taxCents }
  }
  if (code === "EXEMPT") {
    return { subtotalCents: net, dppCents: net, taxCents: 0n, grossCents: net }
  }
  return { subtotalCents: net, dppCents: 0n, taxCents: 0n, grossCents: net }
}

export function vatLabel(code: string | null | undefined): string {
  return isVatCode(code) ? VAT_CODE_META[code].label : "Belum diklasifikasi"
}

export function vatShortLabel(code: string | null | undefined): string {
  return isVatCode(code) ? VAT_CODE_META[code].shortLabel : "Belum diatur"
}
