import { useQuery } from "@tanstack/react-query"
import { getData } from "@/lib/api"
import type { VatCode } from "@/utils/vat"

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
    tax_code?: VatCode | null
    default_uom: string
  }[]
  payment_terms: { id: number; name: string; days: number }[]
}

export function useMasterData(unit: number, enabled: boolean) {
  return useQuery({
    queryKey: ["unit", unit, "master-data"],
    queryFn: ({ signal }) =>
      getData<MasterData>("/master-data", signal, undefined, unit),
    enabled,
  })
}
