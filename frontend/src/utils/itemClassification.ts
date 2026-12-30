export const ITEM_TYPES = [
  "SALES_GOODS",
  "RAW_MATERIAL",
  "SERVICE",
  "CONSUMABLE",
  "OTHER",
] as const

export type ItemType = (typeof ITEM_TYPES)[number]

export type ItemTypeMeta = {
  type: ItemType
  label: string
  shortLabel: string
  description: string
  badgeVariant: "success" | "info" | "warning" | "secondary" | "outline"
}

export const ITEM_TYPE_META: Record<ItemType, ItemTypeMeta> = {
  SALES_GOODS: {
    type: "SALES_GOODS",
    label: "Barang Jualan",
    shortLabel: "Barang Jualan",
    description:
      "Produk jualan ke pelanggan yang tampil di Sales Order & PO Pelanggan (dapat juga dibeli dari vendor/antar-PT jika diaktifkan).",
    badgeVariant: "success",
  },
  RAW_MATERIAL: {
    type: "RAW_MATERIAL",
    label: "Material / Bahan Baku",
    shortLabel: "Material",
    description:
      "Bahan baku, pakan, DOC, OVK, plastik, dan kemasan pembelian; tidak muncul di SO/PO pelanggan.",
    badgeVariant: "info",
  },
  SERVICE: {
    type: "SERVICE",
    label: "Jasa",
    shortLabel: "Jasa",
    description:
      "Jasa logistik, angkutan berpendingin, atau layanan eksternal; tidak muncul di SO/PO pelanggan.",
    badgeVariant: "warning",
  },
  CONSUMABLE: {
    type: "CONSUMABLE",
    label: "Perlengkapan / Consumable",
    shortLabel: "Perlengkapan",
    description:
      "Peralatan kandang, sparepart, dan perlengkapan operasional; tidak muncul di SO/PO pelanggan.",
    badgeVariant: "secondary",
  },
  OTHER: {
    type: "OTHER",
    label: "Lainnya",
    shortLabel: "Lainnya",
    description:
      "Item operasional lain di luar barang jualan; tidak muncul di SO/PO pelanggan.",
    badgeVariant: "outline",
  },
}

export const ITEM_TYPE_OPTIONS: { value: ItemType; label: string }[] =
  ITEM_TYPES.map((type) => ({
    value: type,
    label: ITEM_TYPE_META[type].label,
  }))

export function isItemType(value: string | null | undefined): value is ItemType {
  return (
    typeof value === "string" &&
    (ITEM_TYPES as readonly string[]).includes(value)
  )
}

export function defaultItemTypeForCategory(category?: string | null): ItemType {
  switch (category) {
    case "FEED":
    case "DOC":
    case "OVK":
    case "PACKAGING":
      return "RAW_MATERIAL"
    case "LOGISTICS":
      return "SERVICE"
    case "LIVE_BIRD":
    case "SBB_SBL":
      return "SALES_GOODS"
    default:
      return "OTHER"
  }
}

export function resolveItemType(item?: {
  item_type?: string | null
  category?: string | null
}): ItemType {
  if (isItemType(item?.item_type)) return item.item_type
  return defaultItemTypeForCategory(item?.category)
}

export function isSellableItem(item?: {
  item_type?: string | null
  is_sellable?: boolean | number | null
  category?: string | null
}): boolean {
  if (!item) return false
  const resolved = resolveItemType(item)
  if (resolved !== "SALES_GOODS") return false
  if (item.is_sellable === false || item.is_sellable === 0) return false
  return true
}

export function isPurchasableItem(item?: {
  is_purchasable?: boolean | number | null
}): boolean {
  if (!item) return false
  return item.is_purchasable !== false && item.is_purchasable !== 0
}

export function itemTypeLabel(type?: string | null): string {
  return isItemType(type) ? ITEM_TYPE_META[type].label : "Lainnya"
}

export function itemTypeShortLabel(type?: string | null): string {
  return isItemType(type) ? ITEM_TYPE_META[type].shortLabel : "Lainnya"
}
