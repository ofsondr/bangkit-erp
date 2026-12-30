import { useMemo } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { errorMessage, getData, postData } from "@/lib/api"
import { hasFullAccess, type Role } from "@/lib/session"
import { today } from "@/utils/format"

export type PaginationMeta = {
  current_page: number
  last_page: number
  per_page: number
  total: number
}

export type Paginated<T> = {
  data: T[]
  meta?: PaginationMeta
  current_page?: number
  last_page?: number
  per_page?: number
  total?: number
}

export function paginatedItems<T>(page?: Paginated<T> | null): T[] {
  return Array.isArray(page?.data) ? page.data : []
}

export function paginatedMeta(page?: Paginated<unknown> | null): PaginationMeta {
  const items = paginatedItems(page)
  return {
    current_page: page?.meta?.current_page ?? page?.current_page ?? 1,
    last_page: page?.meta?.last_page ?? page?.last_page ?? 1,
    per_page: page?.meta?.per_page ?? page?.per_page ?? 50,
    total: page?.meta?.total ?? page?.total ?? items.length,
  }
}

export type Customer = {
  id: number
  business_unit_id: number
  code?: string | null
  name: string
  npwp?: string | null
  is_pkp?: boolean | number
  default_tax_code?: string | null
  phone?: string | null
  address?: string | null
  is_internal?: boolean | number
  linked_business_unit_id: number | null
  is_active?: boolean | number
  created_at: string
  updated_at: string
}

export type SalesOrder = {
  id: number
  business_unit_id: number
  number: string
  date: string
  created_by: number
  customer_id: number
  purchase_order_id: number | null
  customer_purchase_order_id?: number | null
  customer_po_number?: string | null
  customer_po_date?: string | null
  customer_po_requested_delivery_date?: string | null
  customer_po_status?: CustomerPurchaseOrderStatus | null
  intercompany_po_number?: string | null
  tax_amount: string | number
  total_amount: string | number
  created_at: string
  updated_at: string
}

export type CustomerPurchaseOrderStatus =
  | "DITERIMA"
  | "VALIDASI"
  | "DITOLAK"
  | "TERKONVERSI"

export type CustomerPurchaseOrderAttachment = {
  name: string
  mime_type?: string | null
  size_bytes?: number | null
}

export type CustomerPurchaseOrderItem = {
  item_id: number
  qty: string | number
  uom: string
  unit_price: string | number
  subtotal: string | number
  tax_code?: string | null
  tax_reason?: string | null
  dpp?: string | number | null
  tax_amount?: string | number | null
}

export type CustomerPurchaseOrder = {
  id: number
  business_unit_id: number
  customer_id: number
  po_number: string
  date: string
  requested_delivery_date: string
  attachment: CustomerPurchaseOrderAttachment | null
  items: CustomerPurchaseOrderItem[]
  total_amount: string | number
  tax_amount: string | number
  status: CustomerPurchaseOrderStatus
  created_by: number
  created_at: string
  updated_at: string
}

export type SalesOrderItem = {
  id: number
  business_unit_id: number
  sales_order_id: number
  item_id: number
  qty: string | number
  uom: string
  unit_price: string | number
  subtotal: string | number
  tax_code?: string | null
  tax_reason?: string | null
  dpp?: string | number | null
  tax_amount?: string | number | null
  created_at?: string
  updated_at?: string
}

export type SalesOrderDetail = SalesOrder & {
  items: SalesOrderItem[]
}

export type Shipment = {
  id: number
  business_unit_id: number
  number: string
  date: string
  created_by: number
  sales_order_id: number
  created_at: string
  updated_at: string
}

export type SalesReturn = {
  id: number
  business_unit_id: number
  shipment_id: number
  number: string
  date: string
  reason: string
  created_by: number
  created_at: string
  updated_at: string
}

export type SalesInvoiceTaxLine = {
  id?: number
  item_id: number
  qty?: string | number
  uom?: string
  subtotal?: string | number
  tax_code: string
  tax_reason?: string | null
  dpp: string | number
  tax_amount: string | number
}

export type SalesInvoice = {
  id: number
  business_unit_id: number
  number: string
  date: string
  created_by: number
  shipment_id: number
  due_date: string
  dpp?: string | number | null
  tax_amount?: string | number | null
  tax_invoice_number?: string | null
  tax_invoice_date?: string | null
  tax_lines?: SalesInvoiceTaxLine[] | null
  total_amount: string | number
  credit_note_amount?: string | number | null
  paid_amount: string | number
  created_at: string
  updated_at: string
}

export type PaymentReceipt = {
  id: number
  business_unit_id: number
  number: string
  date: string
  created_by: number
  sales_invoice_id: number
  amount: string | number
  created_at: string
  updated_at: string
}

export type ArAgingBuckets = {
  current: string
  days_1_30: string
  days_31_60: string
  over_60: string
}

export type ArAgingResponse = {
  as_of: string
  data: ArAgingBuckets
}

export type SalesOrderStatus =
  | "OPEN"
  | "DELIVERED"
  | "RETURNED"
  | "INVOICED"
  | "PARTIAL"
  | "PAID"

export function canOperateSales(role: Role) {
  return hasFullAccess(role) || role === "ADMIN_UNIT"
}

export function canOperateArFinance(role: Role) {
  return canOperateSales(role) || role === "FINANCE_HOLDING"
}

export function toCents(value: string | number | null | undefined): bigint {
  if (value === null || value === undefined || value === "") return 0n
  const normalized =
    typeof value === "number"
      ? value.toFixed(2)
      : String(value).trim().replace(",", ".")
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return 0n
  const negative = normalized.startsWith("-")
  const unsigned = negative ? normalized.slice(1) : normalized
  const [whole, fraction = ""] = unsigned.split(".")
  const padded = (fraction + "00").slice(0, 2)
  const cents = BigInt(whole || "0") * 100n + BigInt(padded)
  return negative ? -cents : cents
}

export function centsToDecimal(cents: bigint): string {
  const safe = cents < 0n ? 0n : cents
  return `${safe / 100n}.${String(safe % 100n).padStart(2, "0")}`
}

export function invoiceRemainingCents(invoice: SalesInvoice): bigint {
  const diff =
    toCents(invoice.total_amount) -
    toCents(invoice.credit_note_amount) -
    toCents(invoice.paid_amount)
  return diff > 0n ? diff : 0n
}

export function invoicePaymentStatus(
  invoice: SalesInvoice
): "UNPAID" | "PARTIAL" | "PAID" {
  const netTotal =
    toCents(invoice.total_amount) - toCents(invoice.credit_note_amount)
  const paid = toCents(invoice.paid_amount)
  if (netTotal <= 0n || paid >= netTotal) return "PAID"
  if (paid <= 0n) return "UNPAID"
  return "PARTIAL"
}

export function useO2cList<T>(
  unit: number,
  path: string,
  page = 1,
  enabled = true
) {
  return useQuery({
    queryKey: ["unit", unit, "o2c", "list", path, page],
    queryFn: ({ signal }) =>
      getData<Paginated<T>>(path, signal, { page }, unit),
    enabled,
  })
}

export function useSalesOrderDetail(
  unit: number,
  orderId: number | null,
  enabled = true
) {
  return useQuery({
    queryKey: ["unit", unit, "o2c", "detail", "/sales-orders", orderId],
    queryFn: ({ signal }) =>
      getData<{ data: SalesOrderDetail }>(
        `/sales-orders/${orderId}`,
        signal,
        undefined,
        unit
      ),
    enabled: enabled && orderId !== null,
  })
}

export function useCustomerPurchaseOrders(
  unit: number,
  page = 1,
  enabled = true
) {
  return useO2cList<CustomerPurchaseOrder>(
    unit,
    "/customer-purchase-orders",
    page,
    enabled
  )
}

export function useConvertibleCustomerPurchaseOrders(
  unit: number,
  enabled = true
) {
  return useQuery({
    queryKey: [
      "unit",
      unit,
      "o2c",
      "list",
      "/customer-purchase-orders",
      "convertible",
    ],
    queryFn: ({ signal }) =>
      getData<Paginated<CustomerPurchaseOrder>>(
        "/customer-purchase-orders",
        signal,
        { page: 1, convertible: 1 },
        unit
      ),
    enabled,
  })
}

export function useCustomerPurchaseOrderDetail(
  unit: number,
  poId: number | null,
  enabled = true
) {
  return useQuery({
    queryKey: [
      "unit",
      unit,
      "o2c",
      "detail",
      "/customer-purchase-orders",
      poId,
    ],
    queryFn: ({ signal }) =>
      getData<{ data: CustomerPurchaseOrder }>(
        `/customer-purchase-orders/${poId}`,
        signal,
        undefined,
        unit
      ),
    enabled: enabled && poId !== null,
  })
}

export function useCustomerPurchaseOrderAction(unit: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      path,
      body = {},
    }: {
      path: string
      body?: unknown
      successMessage?: string
    }) =>
      postData<{ data: CustomerPurchaseOrder & SalesOrder }>(path, body, unit),
    onSuccess: async (result, variables) => {
      const generated = result.data?.number ?? result.data?.po_number
      toast.success(
        variables.successMessage ??
          (generated ? `Tersimpan (${generated})` : "Perubahan disimpan")
      )
      await client.invalidateQueries({
        predicate: ({ queryKey }) =>
          (queryKey[0] === "unit" && queryKey[1] === unit) ||
          (queryKey[0] === "admin" && queryKey[1] === "customers"),
      })
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}

export function useArAging(unit: number, enabled = true) {
  return useQuery({
    queryKey: ["unit", unit, "o2c", "ar-aging"],
    queryFn: ({ signal }) =>
      getData<ArAgingResponse>(
        "/dashboard/ar-aging",
        signal,
        undefined,
        unit
      ),
    enabled,
  })
}

export function useO2cSave(unit: number) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      path,
      body,
    }: {
      path: string
      body: unknown
      successMessage?: string
    }) => postData<{ data: { id: number; number?: string } }>(path, body, unit),
    onSuccess: async (result, variables) => {
      const generated = result.data?.number
      toast.success(
        variables.successMessage ??
          (generated ? `Tersimpan (${generated})` : "Perubahan disimpan")
      )
      await client.invalidateQueries({
        predicate: ({ queryKey }) =>
          (queryKey[0] === "unit" && queryKey[1] === unit) ||
          (queryKey[0] === "admin" && queryKey[1] === "customers"),
      })
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}

export function useO2cLookups(unit: number, enabled = true) {
  const customers = useO2cList<Customer>(unit, "/customers", 1, enabled)
  const customerPos = useCustomerPurchaseOrders(unit, 1, enabled)
  const orders = useO2cList<SalesOrder>(unit, "/sales-orders", 1, enabled)
  const shipments = useO2cList<Shipment>(unit, "/shipments", 1, enabled)
  const returns = useO2cList<SalesReturn>(unit, "/sales-returns", 1, enabled)
  const invoices = useO2cList<SalesInvoice>(
    unit,
    "/sales-invoices",
    1,
    enabled
  )
  const receipts = useO2cList<PaymentReceipt>(
    unit,
    "/payment-receipts",
    1,
    enabled
  )

  return useMemo(() => {
    const customerList = paginatedItems(customers.data)
    const customerPoList = paginatedItems(customerPos.data)
    const orderList = paginatedItems(orders.data)
    const shipmentList = paginatedItems(shipments.data)
    const returnList = paginatedItems(returns.data)
    const invoiceList = paginatedItems(invoices.data)
    const receiptList = paginatedItems(receipts.data)

    const customerById = new Map(customerList.map((c) => [c.id, c]))
    const customerPoById = new Map(customerPoList.map((po) => [po.id, po]))
    const orderById = new Map(orderList.map((o) => [o.id, o]))
    const orderByPoId = new Map<number, SalesOrder>()
    const orderByCustomerPoId = new Map<number, SalesOrder>()
    for (const order of orderList) {
      if (order.purchase_order_id !== null) {
        orderByPoId.set(order.purchase_order_id, order)
      }
      if (
        order.customer_purchase_order_id !== null &&
        order.customer_purchase_order_id !== undefined
      ) {
        orderByCustomerPoId.set(order.customer_purchase_order_id, order)
      }
    }
    const shipmentById = new Map(shipmentList.map((s) => [s.id, s]))
    const shipmentByOrderId = new Map(
      shipmentList.map((s) => [s.sales_order_id, s])
    )
    const returnByShipmentId = new Map(
      returnList.map((r) => [r.shipment_id, r])
    )
    const invoiceById = new Map(invoiceList.map((inv) => [inv.id, inv]))
    const invoiceByShipmentId = new Map(
      invoiceList.map((inv) => [inv.shipment_id, inv])
    )
    const receiptsByInvoiceId = new Map<number, PaymentReceipt[]>()
    for (const receipt of receiptList) {
      const existing = receiptsByInvoiceId.get(receipt.sales_invoice_id)
      if (existing) existing.push(receipt)
      else receiptsByInvoiceId.set(receipt.sales_invoice_id, [receipt])
    }

    const todayStr = today()
    const overdueInvoicesByCustomerId = new Map<number, SalesInvoice[]>()
    for (const invoice of invoiceList) {
      if (
        invoice.due_date < todayStr &&
        invoiceRemainingCents(invoice) > 0n
      ) {
        const shipment = shipmentById.get(invoice.shipment_id)
        const order = shipment ? orderById.get(shipment.sales_order_id) : undefined
        if (!order) continue
        const existing = overdueInvoicesByCustomerId.get(order.customer_id)
        if (existing) existing.push(invoice)
        else overdueInvoicesByCustomerId.set(order.customer_id, [invoice])
      }
    }

    function orderStatus(orderId: number): SalesOrderStatus {
      const shipment = shipmentByOrderId.get(orderId)
      if (!shipment) return "OPEN"
      if (returnByShipmentId.has(shipment.id)) return "RETURNED"
      const invoice = invoiceByShipmentId.get(shipment.id)
      if (!invoice) return "DELIVERED"
      const payStatus = invoicePaymentStatus(invoice)
      if (payStatus === "PAID") return "PAID"
      if (payStatus === "PARTIAL") return "PARTIAL"
      return "INVOICED"
    }

    function customerName(customerId: number) {
      return customerById.get(customerId)?.name ?? `Pelanggan #${customerId}`
    }

    function customerMatches(customerId: number, term: string) {
      const customer = customerById.get(customerId)
      if (!customer) {
        return customerName(customerId).toLowerCase().includes(term)
      }
      return (
        customer.name.toLowerCase().includes(term) ||
        (customer.code ?? "").toLowerCase().includes(term)
      )
    }

    function orderForShipment(shipmentId: number) {
      const shipment = shipmentById.get(shipmentId)
      return shipment ? orderById.get(shipment.sales_order_id) : undefined
    }

    function orderForInvoice(invoice: SalesInvoice) {
      return orderForShipment(invoice.shipment_id)
    }

    const unshippedOrders = orderList.filter(
      (order) => !shipmentByOrderId.has(order.id)
    )
    const pendingShipments = shipmentList.filter(
      (shipment) =>
        !returnByShipmentId.has(shipment.id) &&
        !invoiceByShipmentId.has(shipment.id)
    )
    const openInvoices = invoiceList.filter(
      (invoice) => invoiceRemainingCents(invoice) > 0n
    )

    return {
      queries: {
        customers,
        customerPos,
        orders,
        shipments,
        returns,
        invoices,
        receipts,
      },
      lists: {
        customers: customerList,
        customerPos: customerPoList,
        orders: orderList,
        shipments: shipmentList,
        returns: returnList,
        invoices: invoiceList,
        receipts: receiptList,
      },
      customerById,
      customerPoById,
      orderById,
      orderByPoId,
      orderByCustomerPoId,
      shipmentById,
      shipmentByOrderId,
      returnByShipmentId,
      invoiceById,
      invoiceByShipmentId,
      receiptsByInvoiceId,
      overdueInvoicesByCustomerId,
      orderStatus,
      customerName,
      customerMatches,
      orderForShipment,
      orderForInvoice,
      unshippedOrders,
      pendingShipments,
      openInvoices,
      isPending:
        customers.isPending ||
        customerPos.isPending ||
        orders.isPending ||
        shipments.isPending ||
        returns.isPending ||
        invoices.isPending ||
        receipts.isPending,
      error:
        customers.error ??
        customerPos.error ??
        orders.error ??
        shipments.error ??
        returns.error ??
        invoices.error ??
        receipts.error,
    }
  }, [
    customers,
    customerPos,
    orders,
    shipments,
    returns,
    invoices,
    receipts,
  ])
}
