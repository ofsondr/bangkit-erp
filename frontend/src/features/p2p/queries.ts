import { toast } from "sonner"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  api,
  businessUnitHeaders,
  errorMessage,
  getData,
  postData,
  putData,
} from "@/lib/api"

export type List<T> = {
  data: T[]
  meta: { current_page: number; last_page: number; total: number }
}

export type PurchaseRequest = {
  id: number
  pr_number: string
  request_date: string
  status: string
  notes?: string | null
  requester_name?: string
  items_count?: number
}

export type PurchaseRequestLine = {
  id: number
  item_id: number
  sku: string
  item_name: string
  qty: string
  uom: string
  notes: string | null
}

export type PurchaseRequestDetail = PurchaseRequest & {
  items: PurchaseRequestLine[]
}

export type OrderSummary = {
  id: number
  po_number: string
  vendor_name?: string
  buyer_name?: string
  order_date: string
  expected_delivery_date?: string | null
  status: string
  subtotal?: string
  tax_amount?: string
  total_amount: string
  is_intercompany?: boolean
}

export type InvoiceTaxLine = {
  purchase_order_item_id: number
  item_id: number
  tax_code: string
  tax_reason?: string | null
  gross: string
  subtotal?: string
  dpp: string
  tax_amount: string
}

export type Invoice = {
  id: number
  invoice_number: string
  invoice_date?: string
  due_date: string
  dpp?: string | null
  tax_amount?: string | null
  tax_invoice_number?: string | null
  tax_invoice_date?: string | null
  input_tax_creditable?: boolean
  tax_lines?: InvoiceTaxLine[] | null
  total_amount: string
  paid_amount: string
  payment_status: string
  has_attachment: boolean
  payments: {
    id: number
    payment_date: string
    amount: string
    payment_method?: string
    reference_no?: string | null
    is_advance?: boolean
    has_proof: boolean
  }[]
}

export type OrderLine = {
  id: number
  item_id: number
  item_name: string
  qty: string
  qty_received: string
  uom: string
  unit_price: string
  subtotal: string
  tax_code?: string | null
  tax_reason?: string | null
  dpp?: string | null
  tax_amount?: string | null
}

export type AuditLogEntry = {
  id: number
  action: string
  created_at: string
  actor_name: string | null
}

export type Order = OrderSummary & {
  vendor_id?: number
  payment_term_id?: number
  items: OrderLine[]
  legacy_po_ref?: string | null
  notes?: string | null
  rejection_reason?: string | null
  approval_count?: number
  required_approvals?: number
  creator_name?: string | null
  approver_name?: string | null
  approved_at?: string | null
  purchase_request_number?: string | null
  business_unit?: {
    name: string
    address: string | null
    npwp: string | null
    logo_path: string | null
  }
  vendor?: { name: string; address: string | null; npwp?: string | null }
  payment_term?: { name: string; days?: number }
  receipts?: {
    id: number
    gr_number: string
    received_date: string
    vendor_delivery_note_no?: string | null
    notes?: string | null
  }[]
  invoices?: Invoice[]
  audit_logs?: AuditLogEntry[]
}

export function useUnitData<T>(
  unit: number,
  path: string,
  page = 1,
  enabled = true,
  params?: Record<string, string | number | undefined>
) {
  return useQuery({
    queryKey: ["unit", unit, path, page, params ?? null],
    queryFn: ({ signal }) =>
      getData<T>(path, signal, { page, ...params }, unit),
    enabled,
  })
}

export function useSave(unit: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      path,
      body,
      method = "post",
    }: {
      path: string
      body: unknown
      method?: "post" | "put"
    }) =>
      method === "put"
        ? putData<{ data: { id: number } }>(path, body, unit)
        : postData<{ data: { id: number } }>(path, body, unit),
    onSuccess: async () => {
      toast.success("Perubahan disimpan")
      await client.invalidateQueries({
        predicate: ({ queryKey }) =>
          (queryKey[0] === "unit" && queryKey[1] === unit) ||
          queryKey[0] === "aging" ||
          queryKey[0] === "pending-approvals" ||
          queryKey[0] === "dashboard-summary" ||
          queryKey[0] === "notifications",
      })
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}

export function useDownload(unit: number) {
  return useMutation({
    mutationFn: async ({ path, name }: { path: string; name: string }) => {
      const response = await api.get<Blob>(path, {
        responseType: "blob",
        headers: businessUnitHeaders(unit),
      })
      const url = URL.createObjectURL(response.data)
      const link = document.createElement("a")
      link.href = url
      link.download = name
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}
