import { useQuery } from "@tanstack/react-query"
import { getData } from "@/lib/api"

export type MasterData = {
  vendors: { id: number; name: string; is_internal: boolean }[]
  items: { id: number; sku: string; name: string; default_uom: string }[]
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
