import type { Role } from "@/lib/session"
import type { ItemType } from "@/utils/itemClassification"
import type { VatCode } from "@/utils/vat"

export type CustomerMasterRow = {
  id: number
  business_unit_id: number
  business_unit_code: string
  business_unit_name: string
  code: string | null
  name: string
  npwp: string | null
  is_pkp: boolean
  default_tax_code: VatCode | null
  phone: string | null
  address: string | null
  is_internal: boolean
  linked_business_unit_id: number | null
  linked_unit_code: string | null
  linked_unit_name: string | null
  is_active: boolean
  created_at?: string | null
}

export type VendorRow = {
  id: number
  code: string
  name: string
  npwp: string | null
  is_pkp: boolean
  default_tax_code: VatCode | null
  address: string | null
  phone: string | null
  bank_account: string | null
  is_internal: boolean
  linked_business_unit_id: number | null
  linked_unit_code: string | null
  linked_unit_name: string | null
  is_active: boolean
}

export type ItemRow = {
  id: number
  sku: string
  name: string
  category: string
  item_type: ItemType
  is_sellable: boolean
  is_purchasable: boolean
  tax_code?: VatCode | null
  default_uom: string
  is_active: boolean
}

export type TermRow = {
  id: number
  name: string
  days: number
  description: string | null
}

export type UnitRow = {
  id: number
  code: string
  name: string
  type: string
  npwp: string | null
  is_pkp: boolean
  default_tax_code: VatCode | null
  address: string | null
  bank_info: { bank?: string; account_no?: string; account_name?: string } | null
  logo_url: string | null
  po_number_format: string
  seq_reset_period: string
  po_approval_steps: number
  is_active: boolean
}

export type UserRow = {
  id: number
  name: string
  email: string
  role: Role
  is_internal: boolean
  business_unit_id: number | null
  business_unit_code: string | null
  business_unit_name: string | null
  is_active: boolean
}

export const TAX_INHERIT_VALUE = "ITEM_DEFAULT"
