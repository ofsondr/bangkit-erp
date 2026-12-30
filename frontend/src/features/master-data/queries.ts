import { useQuery } from "@tanstack/react-query"
import { getData } from "@/lib/api"
import type { ItemType } from "@/utils/itemClassification"
import type { VatCode } from "@/utils/vat"

export type MasterDataScope = "sales" | "purchasing"

export type MasterData = {
  vendors: {
    id: number
    code: string
    name: string
    npwp?: string | null
    is_pkp?: boolean
    default_tax_code?: VatCode | null
    is_internal: boolean
  }[]
  items: {
    id: number
    sku: string
    name: string
    category?: string
    item_type?: ItemType
    is_sellable?: boolean
    is_purchasable?: boolean
    tax_code?: VatCode | null
    default_uom: string
  }[]
  payment_terms: { id: number; name: string; days: number }[]
}

export function useMasterData(
  unit: number,
  enabled: boolean,
  scope?: MasterDataScope
) {
  return useQuery({
    queryKey: ["unit", unit, "master-data", scope ?? "all"],
    queryFn: ({ signal }) =>
      getData<MasterData>(
        "/master-data",
        signal,
        scope ? { scope } : undefined,
        unit
      ),
    enabled,
  })
}
