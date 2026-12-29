import { useEffect, useMemo, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { FormCurrencyInput } from "@/components/layout/CurrencyInput"
import { FormDatePicker } from "@/components/layout/DatePicker"
import { ErrorMessage } from "@/components/layout/feedback"
import { FormSelect, OptionSelect } from "@/components/layout/OptionSelect"
import { VatBadge } from "@/components/layout/VatBadge"
import { AlertTriangle } from "reicon-react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { errorMessage, putData } from "@/lib/api"
import type { BusinessUnit } from "@/lib/session"
import {
  InternalToggleBox,
  TaxFieldsSection,
} from "@/features/master-data/MasterDataFields"
import { TAX_INHERIT_VALUE } from "@/features/master-data/types"
import { Switch } from "@/components/ui/switch"
import { useMasterData } from "@/features/master-data/queries"
import { rupiah, tanggal, today } from "@/utils/format"
import {
  centsToDecimalString,
  computeVatCents,
  isVatCode,
  parseDecimalToCents,
  VAT_CODE_META,
  VAT_OPTIONS,
  type VatCode,
} from "@/utils/vat"
import { type List, type OrderSummary, useUnitData } from "@/features/p2p/queries"
import {
  centsToDecimal,
  type Customer,
  invoiceRemainingCents,
  type SalesInvoice,
  type SalesOrder,
  type Shipment,
  useO2cSave,
  useSalesOrderDetail,
} from "./queries"

const NO_LINKED_UNIT = "NONE"

const customerSchema = z.object({
  code: z.string().trim().max(30, "Maksimal 30 karakter."),
  name: z
    .string()
    .trim()
    .min(1, "Masukkan nama pelanggan.")
    .max(150, "Maksimal 150 karakter."),
  npwp: z.string().trim().max(30, "Maksimal 30 karakter."),
  is_pkp: z.boolean(),
  default_tax_code: z.string(),
  phone: z.string().trim().max(30, "Maksimal 30 karakter."),
  address: z.string().trim().max(1000, "Maksimal 1.000 karakter."),
  is_internal: z.boolean(),
  linked_business_unit_id: z.string(),
  is_active: z.boolean(),
})

export function CreateCustomerDialog({
  unit,
  units = [],
  allowInternal = false,
  editing = null,
  open,
  onOpenChange,
  onCreated,
}: {
  unit: number
  units?: BusinessUnit[]
  allowInternal?: boolean
  editing?: Customer | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: (customerId: number) => void
}) {
  const client = useQueryClient()
  const save = useO2cSave(unit)
  const update = useMutation({
    mutationFn: ({ id, body }: { id: number; body: unknown }) =>
      putData<{ data: { id: number } }>(`/admin/customers/${id}`, body),
    onSuccess: async () => {
      toast.success("Data pelanggan diperbarui")
      await client.invalidateQueries({
        predicate: ({ queryKey }) =>
          (queryKey[0] === "unit" && queryKey[1] === unit) ||
          (queryKey[0] === "admin" && queryKey[1] === "customers"),
      })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      code: "",
      name: "",
      npwp: "",
      is_pkp: false,
      default_tax_code: TAX_INHERIT_VALUE,
      phone: "",
      address: "",
      is_internal: false,
      linked_business_unit_id: NO_LINKED_UNIT,
      is_active: true,
    },
  })

  const isInternal = useWatch({ control, name: "is_internal" })
  const isPkp = useWatch({ control, name: "is_pkp" })
  const npwpValue = useWatch({ control, name: "npwp" })
  const defaultTaxCode = useWatch({ control, name: "default_tax_code" })
  const linkedUnitId = useWatch({ control, name: "linked_business_unit_id" })
  const isActive = useWatch({ control, name: "is_active" })

  useEffect(() => {
    if (open) {
      save.reset()
      update.reset()
      if (editing) {
        reset({
          code: editing.code ?? "",
          name: editing.name,
          npwp: editing.npwp ?? "",
          is_pkp: Boolean(editing.is_pkp),
          default_tax_code: editing.default_tax_code ?? TAX_INHERIT_VALUE,
          phone: editing.phone ?? "",
          address: editing.address ?? "",
          is_internal: Boolean(
            editing.is_internal || editing.linked_business_unit_id !== null
          ),
          linked_business_unit_id: editing.linked_business_unit_id
            ? String(editing.linked_business_unit_id)
            : NO_LINKED_UNIT,
          is_active:
            editing.is_active === undefined ? true : Boolean(editing.is_active),
        })
      } else {
        reset({
          code: "",
          name: "",
          npwp: "",
          is_pkp: false,
          default_tax_code: TAX_INHERIT_VALUE,
          phone: "",
          address: "",
          is_internal: false,
          linked_business_unit_id: NO_LINKED_UNIT,
          is_active: true,
        })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing?.id])

  const pending = save.isPending || update.isPending
  const linkableUnits = units.filter((u) => u.id !== unit)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {editing ? "Ubah pelanggan" : "Pelanggan baru"}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? "Perbarui identitas, penanda internal antar-PT, serta profil NPWP dan PPN pelanggan."
              : "Tambahkan pelanggan beserta informasi NPWP, status PKP, dan kode PPN default untuk PT aktif."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={handleSubmit((values) => {
            const payload = {
              business_unit_id: unit,
              code: values.code || null,
              name: values.name,
              npwp: values.npwp || null,
              is_pkp: values.is_pkp,
              default_tax_code:
                values.default_tax_code === TAX_INHERIT_VALUE
                  ? null
                  : values.default_tax_code,
              phone: values.phone || null,
              address: values.address || null,
              is_internal: allowInternal ? values.is_internal : false,
              linked_business_unit_id:
                allowInternal &&
                values.is_internal &&
                values.linked_business_unit_id !== NO_LINKED_UNIT
                  ? Number(values.linked_business_unit_id)
                  : null,
              is_active: values.is_active,
            }

            if (editing) {
              update.mutate(
                { id: editing.id, body: payload },
                {
                  onSuccess: () => {
                    onOpenChange(false)
                  },
                }
              )
              return
            }

            save.mutate(
              {
                path: "/customers",
                body: payload,
                successMessage: `Pelanggan "${values.name}" ditambahkan`,
              },
              {
                onSuccess: (result) => {
                  onOpenChange(false)
                  onCreated?.(result.data.id)
                },
              }
            )
          })}
        >
          <FieldGroup className="flex flex-col gap-4">
            {units.length > 0 && (
              <InternalToggleBox
                id="o2c-customer-internal"
                checked={isInternal}
                disabled={!allowInternal}
                label="Pelanggan Internal (Antar-PT)"
                description="Centang jika pelanggan ini merupakan entitas internal Bangkit Group untuk transaksi intercompany."
                lockedHint="Hanya administrator Holding yang dapat menandai pelanggan internal antar-PT."
                onCheckedChange={(checked) => {
                  setValue("is_internal", checked)
                  if (!checked) {
                    setValue("linked_business_unit_id", NO_LINKED_UNIT)
                  }
                }}
              />
            )}

            {allowInternal && isInternal && linkableUnits.length > 0 && (
              <Field>
                <FieldLabel>Tautkan ke PT internal (opsional)</FieldLabel>
                <OptionSelect
                  label="Tautkan ke PT internal"
                  value={linkedUnitId}
                  options={[
                    { value: NO_LINKED_UNIT, label: "Tanpa tautan PT spesifik" },
                    ...linkableUnits.map((u) => ({
                      value: String(u.id),
                      label: `${u.code} - ${u.name}`,
                    })),
                  ]}
                  onChange={(value) => {
                    setValue("linked_business_unit_id", value)
                    const matched = linkableUnits.find(
                      (u) => String(u.id) === value
                    )
                    if (matched) {
                      setValue("code", `INT-${matched.code}`)
                      setValue("name", matched.name)
                    }
                  }}
                />
              </Field>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <Field data-invalid={!!errors.code}>
                <FieldLabel htmlFor="customer-code">
                  Kode pelanggan (opsional)
                </FieldLabel>
                <Input
                  id="customer-code"
                  maxLength={30}
                  className="font-mono"
                  placeholder={isInternal ? "cth. INT-BMU" : "cth. CUST-001"}
                  aria-invalid={!!errors.code}
                  {...register("code")}
                />
                {errors.code && <FieldError errors={[errors.code]} />}
              </Field>
              <Field data-invalid={!!errors.name}>
                <FieldLabel htmlFor="customer-name">Nama pelanggan</FieldLabel>
                <Input
                  id="customer-name"
                  required
                  maxLength={150}
                  placeholder="cth. Restoran Nusantara"
                  aria-invalid={!!errors.name}
                  {...register("name")}
                />
                {errors.name && <FieldError errors={[errors.name]} />}
              </Field>
            </div>

            <TaxFieldsSection
              idPrefix="o2c-customer"
              npwp={npwpValue}
              isPkp={isPkp}
              defaultTaxCode={defaultTaxCode}
              pkpDescription="Centang jika pelanggan berstatus PKP dan memerlukan penerbitan Faktur Pajak Keluaran."
              onNpwpChange={(v) => setValue("npwp", v)}
              onPkpChange={(v) => setValue("is_pkp", v)}
              onDefaultTaxCodeChange={(v) => setValue("default_tax_code", v)}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <Field data-invalid={!!errors.phone}>
                <FieldLabel htmlFor="customer-phone">Telepon</FieldLabel>
                <Input
                  id="customer-phone"
                  maxLength={30}
                  placeholder="cth. 021-7209415"
                  aria-invalid={!!errors.phone}
                  {...register("phone")}
                />
                {errors.phone && <FieldError errors={[errors.phone]} />}
              </Field>
              <Field orientation="horizontal" className="self-end pb-1.5">
                <Switch
                  id="o2c-customer-active"
                  checked={isActive}
                  onCheckedChange={(checked) => setValue("is_active", checked)}
                />
                <FieldLabel htmlFor="o2c-customer-active">
                  Pelanggan aktif
                </FieldLabel>
              </Field>
            </div>

            <Field data-invalid={!!errors.address}>
              <FieldLabel htmlFor="customer-address">Alamat</FieldLabel>
              <Textarea
                id="customer-address"
                rows={2}
                placeholder="Alamat pengiriman atau alamat faktur pelanggan"
                aria-invalid={!!errors.address}
                {...register("address")}
              />
              {errors.address && <FieldError errors={[errors.address]} />}
            </Field>
          </FieldGroup>
          <ErrorMessage error={save.error ?? update.error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner data-icon="inline-start" />}
              {pending
                ? "Menyimpan…"
                : editing
                  ? "Simpan Perubahan"
                  : "Tambah Pelanggan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const convertPoSchema = z.object({
  purchase_order_id: z.string().min(1, "Pilih PO intercompany."),
  date: z.iso.date("Pilih tanggal Sales Order."),
})

export function ConvertIntercompanyPoDialog({
  unit,
  open,
  onOpenChange,
  presetOrder,
  convertedPoIds,
  onConverted,
}: {
  unit: number
  open: boolean
  onOpenChange: (open: boolean) => void
  presetOrder?: {
    id: number
    po_number: string
    buyer_name?: string
    order_date: string
    total_amount: string
  } | null
  convertedPoIds?: Set<number>
  onConverted?: (salesOrderId: number) => void
}) {
  const save = useO2cSave(unit)
  const inbox = useUnitData<List<OrderSummary>>(
    unit,
    "/intercompany-inbox",
    1,
    open && !presetOrder
  )

  const eligiblePos = (inbox.data?.data ?? []).filter(
    (po) =>
      ["APPROVED", "PARTIAL_RECEIVED", "RECEIVED"].includes(po.status) &&
      !convertedPoIds?.has(po.id)
  )

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(convertPoSchema),
    defaultValues: {
      purchase_order_id: presetOrder ? String(presetOrder.id) : "",
      date: today(),
    },
  })

  useEffect(() => {
    if (open) {
      save.reset()
      const defaultDate =
        presetOrder && presetOrder.order_date > today()
          ? presetOrder.order_date
          : today()
      reset({
        purchase_order_id: presetOrder ? String(presetOrder.id) : "",
        date: defaultDate,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetOrder?.id])

  const selectedPoId = useWatch({ control, name: "purchase_order_id" })
  const activePo =
    presetOrder ??
    eligiblePos.find((po) => String(po.id) === selectedPoId) ??
    null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Konversi PO intercompany ke Sales Order</DialogTitle>
          <DialogDescription>
            Menyalin daftar item dan pajak dari PO intercompany yang disetujui
            ke Sales Order baru.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={handleSubmit((values) => {
            save.mutate(
              {
                path: `/intercompany-inbox/${values.purchase_order_id}/sales-order`,
                body: { date: values.date },
              },
              {
                onSuccess: (result) => {
                  onOpenChange(false)
                  onConverted?.(result.data.id)
                },
              }
            )
          })}
        >
          <FieldGroup>
            {presetOrder ? (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-semibold">{presetOrder.po_number}</p>
                <p className="text-xs text-muted-foreground">
                  {presetOrder.buyer_name ?? "Pembeli intercompany"} · Tanggal
                  PO {tanggal(presetOrder.order_date)} ·{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {rupiah(presetOrder.total_amount)}
                  </span>
                </p>
              </div>
            ) : (
              <Field data-invalid={!!errors.purchase_order_id}>
                <FieldLabel>PO intercompany disetujui</FieldLabel>
                <FormSelect
                  control={control}
                  name="purchase_order_id"
                  label="PO intercompany disetujui"
                  placeholder={
                    inbox.isPending
                      ? "Memuat inbox…"
                      : eligiblePos.length
                        ? "Pilih PO untuk dikonversi"
                        : "Tidak ada PO intercompany yang belum dikonversi"
                  }
                  options={eligiblePos.map((po) => ({
                    value: String(po.id),
                    label: `${po.po_number} · ${po.buyer_name ?? "Pembeli"} (${rupiah(po.total_amount)})`,
                  }))}
                />
                {!inbox.isPending && eligiblePos.length === 0 && (
                  <FieldDescription>
                    PO disetujui dari PT Bangkit Mitra Unggas akan muncul saat
                    PT produksi (BSSP, GSS, MMM) dipilih.
                  </FieldDescription>
                )}
                {errors.purchase_order_id && (
                  <FieldError errors={[errors.purchase_order_id]} />
                )}
              </Field>
            )}

            <Field data-invalid={!!errors.date}>
              <FieldLabel>Tanggal Sales Order</FieldLabel>
              <FormDatePicker
                control={control}
                name="date"
                label="Tanggal Sales Order"
                placeholder="Pilih tanggal"
              />
              {activePo && (
                <FieldDescription>
                  Harus sama dengan atau setelah tanggal PO (
                  {tanggal(activePo.order_date)}).
                </FieldDescription>
              )}
              {errors.date && <FieldError errors={[errors.date]} />}
            </Field>
          </FieldGroup>

          <ErrorMessage error={inbox.error ?? save.error} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={
                save.isPending || (!presetOrder && eligiblePos.length === 0)
              }
            >
              {save.isPending && <Spinner data-icon="inline-start" />}
              {save.isPending ? "Mengonversi…" : "Konversi ke Sales Order"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const deliverySchema = z.object({
  sales_order_id: z.string().min(1, "Pilih Sales Order."),
  date: z.iso.date("Pilih tanggal pengiriman."),
})

export function CreateDeliveryDialog({
  unit,
  open,
  onOpenChange,
  presetOrder,
  unshippedOrders = [],
  customerName,
  onCreated,
}: {
  unit: number
  open: boolean
  onOpenChange: (open: boolean) => void
  presetOrder?: SalesOrder | null
  unshippedOrders?: SalesOrder[]
  customerName: (customerId: number) => string
  onCreated?: (shipmentId: number) => void
}) {
  const save = useO2cSave(unit)
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(deliverySchema),
    defaultValues: {
      sales_order_id: presetOrder ? String(presetOrder.id) : "",
      date: today(),
    },
  })

  useEffect(() => {
    if (open) {
      save.reset()
      const minDate = presetOrder?.date
      const defaultDate = minDate && minDate > today() ? minDate : today()
      reset({
        sales_order_id: presetOrder ? String(presetOrder.id) : "",
        date: defaultDate,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetOrder?.id])

  const selectedId = useWatch({ control, name: "sales_order_id" })
  const activeOrder =
    presetOrder ??
    unshippedOrders.find((o) => String(o.id) === selectedId) ??
    null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Catat pengiriman (DO)</DialogTitle>
          <DialogDescription>
            Terbitkan Surat Jalan / Delivery Order untuk Sales Order yang masih
            terbuka. Setiap Sales Order memiliki satu catatan pengiriman.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={handleSubmit((values) => {
            save.mutate(
              {
                path: `/sales-orders/${values.sales_order_id}/shipments`,
                body: { date: values.date },
              },
              {
                onSuccess: (result) => {
                  onOpenChange(false)
                  onCreated?.(result.data.id)
                },
              }
            )
          })}
        >
          <FieldGroup>
            {presetOrder ? (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-semibold">{presetOrder.number}</p>
                <p className="text-xs text-muted-foreground">
                  {customerName(presetOrder.customer_id)} · Tanggal SO{" "}
                  {tanggal(presetOrder.date)} ·{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {rupiah(presetOrder.total_amount)}
                  </span>
                </p>
              </div>
            ) : (
              <Field data-invalid={!!errors.sales_order_id}>
                <FieldLabel>Sales Order terbuka</FieldLabel>
                <FormSelect
                  control={control}
                  name="sales_order_id"
                  label="Sales Order terbuka"
                  placeholder={
                    unshippedOrders.length
                      ? "Pilih Sales Order"
                      : "Semua Sales Order sudah dikirim"
                  }
                  options={unshippedOrders.map((order) => ({
                    value: String(order.id),
                    label: `${order.number} · ${customerName(order.customer_id)} (${rupiah(order.total_amount)})`,
                  }))}
                />
                {errors.sales_order_id && (
                  <FieldError errors={[errors.sales_order_id]} />
                )}
              </Field>
            )}

            <Field data-invalid={!!errors.date}>
              <FieldLabel>Tanggal pengiriman</FieldLabel>
              <FormDatePicker
                control={control}
                name="date"
                label="Tanggal pengiriman"
                placeholder="Pilih tanggal pengiriman"
              />
              {activeOrder && (
                <FieldDescription>
                  Harus sama dengan atau setelah tanggal Sales Order (
                  {tanggal(activeOrder.date)}).
                </FieldDescription>
              )}
              {errors.date && <FieldError errors={[errors.date]} />}
            </Field>
          </FieldGroup>

          <ErrorMessage error={save.error} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={
                save.isPending || (!presetOrder && unshippedOrders.length === 0)
              }
            >
              {save.isPending && <Spinner data-icon="inline-start" />}
              {save.isPending ? "Menyimpan…" : "Catat Pengiriman"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const returnSchema = z.object({
  shipment_id: z.string().min(1, "Pilih pengiriman."),
  date: z.iso.date("Pilih tanggal retur."),
  reason: z
    .string()
    .trim()
    .min(1, "Masukkan alasan retur.")
    .max(255, "Maksimal 255 karakter."),
})

export function CreateReturnDialog({
  unit,
  open,
  onOpenChange,
  presetShipment,
  pendingShipments = [],
  shipmentLabel,
  onCreated,
}: {
  unit: number
  open: boolean
  onOpenChange: (open: boolean) => void
  presetShipment?: Shipment | null
  pendingShipments?: Shipment[]
  shipmentLabel: (shipment: Shipment) => string
  onCreated?: (returnId: number) => void
}) {
  const save = useO2cSave(unit)
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(returnSchema),
    defaultValues: {
      shipment_id: presetShipment ? String(presetShipment.id) : "",
      date: today(),
      reason: "",
    },
  })

  useEffect(() => {
    if (open) {
      save.reset()
      const minDate = presetShipment?.date
      const defaultDate = minDate && minDate > today() ? minDate : today()
      reset({
        shipment_id: presetShipment ? String(presetShipment.id) : "",
        date: defaultDate,
        reason: "",
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetShipment?.id])

  const selectedId = useWatch({ control, name: "shipment_id" })
  const activeShipment =
    presetShipment ??
    pendingShipments.find((s) => String(s.id) === selectedId) ??
    null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Catat retur penjualan (sebelum invoice)</DialogTitle>
          <DialogDescription>
            Mencatat pengembalian penuh sebelum penagihan. Setelah diretur,
            invoice AR tidak lagi dapat diterbitkan untuk pengiriman ini.
          </DialogDescription>
        </DialogHeader>
        <Alert variant="destructive">
          <AlertTriangle aria-hidden />
          <AlertDescription>
            Retur bersifat final dan hanya diizinkan sebelum invoice AR
            diterbitkan.
          </AlertDescription>
        </Alert>
        <form
          className="flex flex-col gap-4"
          onSubmit={handleSubmit((values) => {
            save.mutate(
              {
                path: `/shipments/${values.shipment_id}/returns`,
                body: { date: values.date, reason: values.reason },
              },
              {
                onSuccess: (result) => {
                  onOpenChange(false)
                  onCreated?.(result.data.id)
                },
              }
            )
          })}
        >
          <FieldGroup>
            {presetShipment ? (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-semibold">{presetShipment.number}</p>
                <p className="text-xs text-muted-foreground">
                  {shipmentLabel(presetShipment)} · Terkirim{" "}
                  {tanggal(presetShipment.date)}
                </p>
              </div>
            ) : (
              <Field data-invalid={!!errors.shipment_id}>
                <FieldLabel>Pengiriman (belum ditagih)</FieldLabel>
                <FormSelect
                  control={control}
                  name="shipment_id"
                  label="Pengiriman"
                  placeholder={
                    pendingShipments.length
                      ? "Pilih pengiriman yang belum ditagih"
                      : "Tidak ada pengiriman yang dapat diretur"
                  }
                  options={pendingShipments.map((shipment) => ({
                    value: String(shipment.id),
                    label: `${shipment.number} · ${shipmentLabel(shipment)}`,
                  }))}
                />
                {errors.shipment_id && (
                  <FieldError errors={[errors.shipment_id]} />
                )}
              </Field>
            )}

            <Field data-invalid={!!errors.date}>
              <FieldLabel>Tanggal retur</FieldLabel>
              <FormDatePicker
                control={control}
                name="date"
                label="Tanggal retur"
                placeholder="Pilih tanggal retur"
              />
              {activeShipment && (
                <FieldDescription>
                  Harus sama dengan atau setelah tanggal pengiriman (
                  {tanggal(activeShipment.date)}).
                </FieldDescription>
              )}
              {errors.date && <FieldError errors={[errors.date]} />}
            </Field>

            <Field data-invalid={!!errors.reason}>
              <FieldLabel htmlFor="return-reason">Alasan retur</FieldLabel>
              <Textarea
                id="return-reason"
                rows={3}
                maxLength={255}
                required
                placeholder="cth. Pengiriman ditolak pelanggan karena kendala suhu / kualitas"
                aria-invalid={!!errors.reason}
                {...register("reason")}
              />
              {errors.reason && <FieldError errors={[errors.reason]} />}
            </Field>
          </FieldGroup>

          <ErrorMessage error={save.error} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={
                save.isPending ||
                (!presetShipment && pendingShipments.length === 0)
              }
            >
              {save.isPending && <Spinner data-icon="inline-start" />}
              {save.isPending ? "Menyimpan…" : "Konfirmasi Retur"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const invoiceSchema = z
  .object({
    shipment_id: z.string().min(1, "Pilih pengiriman."),
    date: z.iso.date("Pilih tanggal invoice."),
    due_date: z.iso.date("Pilih tanggal jatuh tempo."),
    tax_invoice_number: z.string().trim().max(60, "Maksimal 60 karakter."),
    tax_invoice_date: z.string(),
  })
  .refine((values) => values.due_date >= values.date, {
    path: ["due_date"],
    message: "Tanggal jatuh tempo harus sama dengan atau setelah tanggal invoice.",
  })

export function CreateSalesInvoiceDialog({
  unit,
  open,
  onOpenChange,
  presetShipment,
  pendingShipments = [],
  shipmentLabel,
  onCreated,
}: {
  unit: number
  open: boolean
  onOpenChange: (open: boolean) => void
  presetShipment?: Shipment | null
  pendingShipments?: Shipment[]
  shipmentLabel: (shipment: Shipment) => string
  onCreated?: (invoiceId: number) => void
}) {
  const save = useO2cSave(unit)
  const master = useMasterData(unit, open)
  const [lineOverrides, setLineOverrides] = useState<
    Record<number, { tax_code: VatCode; tax_reason: string }>
  >({})
  const [overrideError, setOverrideError] = useState<string | null>(null)

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      shipment_id: presetShipment ? String(presetShipment.id) : "",
      date: today(),
      due_date: today(),
      tax_invoice_number: "",
      tax_invoice_date: "",
    },
  })

  useEffect(() => {
    if (open) {
      save.reset()
      const minDate = presetShipment?.date
      const defaultDate = minDate && minDate > today() ? minDate : today()
      reset({
        shipment_id: presetShipment ? String(presetShipment.id) : "",
        date: defaultDate,
        due_date: defaultDate,
        tax_invoice_number: "",
        tax_invoice_date: "",
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetShipment?.id])

  function handleInvoiceDialogOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setLineOverrides({})
      setOverrideError(null)
    }
    onOpenChange(nextOpen)
  }

  const selectedId = useWatch({ control, name: "shipment_id" })
  const activeShipment =
    presetShipment ??
    pendingShipments.find((s) => String(s.id) === selectedId) ??
    null

  const orderDetail = useSalesOrderDetail(
    unit,
    activeShipment?.sales_order_id ?? null,
    open && Boolean(activeShipment)
  )

  const itemById = useMemo(
    () => new Map((master.data?.items ?? []).map((item) => [item.id, item])),
    [master.data?.items]
  )

  const soLines = useMemo(
    () =>
      Array.isArray(orderDetail.data?.data?.items)
        ? orderDetail.data.data.items
        : [],
    [orderDetail.data]
  )
  const canOverrideVat =
    soLines.length > 0 && soLines.every((line) => isVatCode(line.tax_code))

  const vatPreview = useMemo(() => {
    let subtotal = 0n
    let dpp = 0n
    let tax = 0n
    for (const line of soLines) {
      const sub = parseDecimalToCents(line.subtotal)
      subtotal += sub
      const override = lineOverrides[line.id]
      if (override && override.tax_code !== line.tax_code) {
        const calc = computeVatCents(sub, override.tax_code)
        dpp += calc.dppCents
        tax += calc.taxCents
      } else if (isVatCode(line.tax_code)) {
        dpp += parseDecimalToCents(line.dpp)
        tax += parseDecimalToCents(line.tax_amount)
      }
    }
    return { subtotal, dpp, tax, total: subtotal + tax }
  }, [soLines, lineOverrides])

  return (
    <Dialog open={open} onOpenChange={handleInvoiceDialogOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Terbitkan invoice AR</DialogTitle>
          <DialogDescription>
            Membuat invoice piutang (AR) beserta DPP, PPN keluaran, dan data
            Faktur Pajak. Pengiriman yang sudah diretur tidak dapat ditagihkan.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={handleSubmit((values) => {
            setOverrideError(null)
            const tax_overrides: {
              sales_order_item_id: number
              tax_code: VatCode
              tax_reason: string
            }[] = []
            if (canOverrideVat) {
              for (const line of soLines) {
                const override = lineOverrides[line.id]
                if (!override || override.tax_code === line.tax_code) continue
                if (!override.tax_reason.trim()) {
                  const info = itemById.get(line.item_id)
                  setOverrideError(
                    `Alasan override PPN wajib diisi untuk ${info?.name ?? `Item #${line.item_id}`}.`
                  )
                  return
                }
                tax_overrides.push({
                  sales_order_item_id: line.id,
                  tax_code: override.tax_code,
                  tax_reason: override.tax_reason.trim(),
                })
              }
            }

            const body: Record<string, unknown> = {
              date: values.date,
              due_date: values.due_date,
              tax_invoice_number: values.tax_invoice_number || null,
              tax_invoice_date: values.tax_invoice_date || null,
            }
            if (tax_overrides.length > 0) {
              body.tax_overrides = tax_overrides
            }

            save.mutate(
              {
                path: `/shipments/${values.shipment_id}/sales-invoices`,
                body,
              },
              {
                onSuccess: (result) => {
                  handleInvoiceDialogOpenChange(false)
                  onCreated?.(result.data.id)
                },
              }
            )
          })}
        >
          <FieldGroup>
            {presetShipment ? (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-semibold">{presetShipment.number}</p>
                <p className="text-xs text-muted-foreground">
                  {shipmentLabel(presetShipment)} · Terkirim{" "}
                  {tanggal(presetShipment.date)}
                </p>
              </div>
            ) : (
              <Field data-invalid={!!errors.shipment_id}>
                <FieldLabel>Pengiriman (belum ditagih)</FieldLabel>
                <FormSelect
                  control={control}
                  name="shipment_id"
                  label="Pengiriman"
                  placeholder={
                    pendingShipments.length
                      ? "Pilih pengiriman"
                      : "Tidak ada pengiriman yang menunggu invoice"
                  }
                  options={pendingShipments.map((shipment) => ({
                    value: String(shipment.id),
                    label: `${shipment.number} · ${shipmentLabel(shipment)}`,
                  }))}
                  afterChange={() => {
                    setLineOverrides({})
                    setOverrideError(null)
                  }}
                />
                {errors.shipment_id && (
                  <FieldError errors={[errors.shipment_id]} />
                )}
              </Field>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <Field data-invalid={!!errors.date}>
                <FieldLabel>Tanggal invoice</FieldLabel>
                <FormDatePicker
                  control={control}
                  name="date"
                  label="Tanggal invoice"
                  placeholder="Pilih tanggal invoice"
                />
                {activeShipment && (
                  <FieldDescription>
                    Pada atau setelah {tanggal(activeShipment.date)}.
                  </FieldDescription>
                )}
                {errors.date && <FieldError errors={[errors.date]} />}
              </Field>

              <Field data-invalid={!!errors.due_date}>
                <FieldLabel>Tanggal jatuh tempo</FieldLabel>
                <FormDatePicker
                  control={control}
                  name="due_date"
                  label="Tanggal jatuh tempo"
                  placeholder="Pilih jatuh tempo"
                />
                {errors.due_date && <FieldError errors={[errors.due_date]} />}
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field data-invalid={!!errors.tax_invoice_number}>
                <FieldLabel>Nomor Faktur Pajak (opsional)</FieldLabel>
                <Input
                  maxLength={60}
                  placeholder="cth. 010.000-26.00000001"
                  aria-invalid={!!errors.tax_invoice_number}
                  {...register("tax_invoice_number")}
                />
                {errors.tax_invoice_number && (
                  <FieldError errors={[errors.tax_invoice_number]} />
                )}
              </Field>

              <Field>
                <FieldLabel>Tanggal Faktur Pajak (opsional)</FieldLabel>
                <FormDatePicker
                  control={control}
                  name="tax_invoice_date"
                  label="Tanggal Faktur Pajak"
                  placeholder="Sama dengan tanggal invoice jika kosong"
                  clearable
                />
                <FieldDescription>
                  Menentukan masa pajak PPN Keluaran di laporan Closing.
                </FieldDescription>
              </Field>
            </div>

            {canOverrideVat && (
              <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/20 p-3.5">
                <div className="flex flex-col gap-0.5">
                  <p className="text-xs font-semibold text-foreground">
                    Klasifikasi PPN per baris (opsional override)
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Mengikuti kode pajak Sales Order. Ubah hanya jika diperlukan
                    saat penerbitan faktur dengan mencantumkan alasan.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {soLines.map((line) => {
                    const origCode = line.tax_code as VatCode
                    const draft = lineOverrides[line.id]
                    const activeCode = draft?.tax_code ?? origCode
                    const isChanged = activeCode !== origCode
                    const subCents = parseDecimalToCents(line.subtotal)
                    const calc = computeVatCents(subCents, activeCode)
                    const itemInfo = itemById.get(line.item_id)

                    return (
                      <div
                        key={line.id}
                        className="flex flex-col gap-2 rounded-md border border-border/80 bg-card p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium">
                              {itemInfo
                                ? `${itemInfo.sku} - ${itemInfo.name}`
                                : `Item #${line.item_id}`}
                            </span>
                            <VatBadge code={activeCode} compact />
                          </div>
                          <div className="flex items-center gap-3 text-xs tabular-nums text-muted-foreground">
                            <span>Subtotal {rupiah(line.subtotal)}</span>
                            <span>
                              DPP {rupiah(centsToDecimalString(calc.dppCents))}
                            </span>
                            <span className="font-semibold text-foreground">
                              PPN {rupiah(centsToDecimalString(calc.taxCents))}
                            </span>
                          </div>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <OptionSelect
                            label={`Kode PPN untuk item ${line.item_id}`}
                            value={activeCode}
                            options={VAT_OPTIONS}
                            onChange={(val) => {
                              setOverrideError(null)
                              const nextCode = val as VatCode
                              setLineOverrides((prev) => {
                                if (nextCode === origCode) {
                                  const next = { ...prev }
                                  delete next[line.id]
                                  return next
                                }
                                return {
                                  ...prev,
                                  [line.id]: {
                                    tax_code: nextCode,
                                    tax_reason: prev[line.id]?.tax_reason ?? "",
                                  },
                                }
                              })
                            }}
                          />
                          {isChanged && (
                            <Input
                              required
                              maxLength={255}
                              placeholder={`Alasan ubah dari ${VAT_CODE_META[origCode].shortLabel}…`}
                              value={draft?.tax_reason ?? ""}
                              onChange={(e) => {
                                setOverrideError(null)
                                setLineOverrides((prev) => ({
                                  ...prev,
                                  [line.id]: {
                                    tax_code: activeCode,
                                    tax_reason: e.target.value,
                                  },
                                }))
                              }}
                            />
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
                <dl className="grid grid-cols-2 gap-3 rounded-md border border-border/80 bg-card px-3 py-2 text-xs tabular-nums sm:grid-cols-4">
                  <div>
                    <dt className="text-muted-foreground">Subtotal</dt>
                    <dd className="font-medium">
                      {rupiah(centsToDecimalString(vatPreview.subtotal))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Total DPP</dt>
                    <dd className="font-medium">
                      {rupiah(centsToDecimalString(vatPreview.dpp))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">PPN Keluaran</dt>
                    <dd className="font-medium">
                      {rupiah(centsToDecimalString(vatPreview.tax))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Total Invoice AR</dt>
                    <dd className="font-semibold text-primary">
                      {rupiah(centsToDecimalString(vatPreview.total))}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </FieldGroup>

          {overrideError && (
            <p role="alert" className="text-sm text-destructive">
              {overrideError}
            </p>
          )}
          <ErrorMessage error={save.error} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => handleInvoiceDialogOpenChange(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={
                save.isPending ||
                (!presetShipment && pendingShipments.length === 0)
              }
            >
              {save.isPending && <Spinner data-icon="inline-start" />}
              {save.isPending ? "Menerbitkan…" : "Terbitkan Invoice AR"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const receiptSchema = z.object({
  sales_invoice_id: z.string().min(1, "Pilih invoice AR."),
  date: z.iso.date("Pilih tanggal pembayaran."),
  amount: z
    .string()
    .regex(
      /^\d{1,13}(\.\d{1,2})?$/,
      "Masukkan nominal dengan maksimal dua angka desimal."
    )
    .refine((value) => Number(value) > 0, "Nominal harus lebih besar dari nol."),
})

export function CreatePaymentReceiptDialog({
  unit,
  open,
  onOpenChange,
  presetInvoice,
  openInvoices = [],
  invoiceLabel,
  onCreated,
}: {
  unit: number
  open: boolean
  onOpenChange: (open: boolean) => void
  presetInvoice?: SalesInvoice | null
  openInvoices?: SalesInvoice[]
  invoiceLabel: (invoice: SalesInvoice) => string
  onCreated?: (receiptId: number) => void
}) {
  const save = useO2cSave(unit)
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(receiptSchema),
    defaultValues: {
      sales_invoice_id: presetInvoice ? String(presetInvoice.id) : "",
      date: today(),
      amount: presetInvoice
        ? centsToDecimal(invoiceRemainingCents(presetInvoice))
        : "",
    },
  })

  useEffect(() => {
    if (open) {
      save.reset()
      const minDate = presetInvoice?.date
      const defaultDate = minDate && minDate > today() ? minDate : today()
      reset({
        sales_invoice_id: presetInvoice ? String(presetInvoice.id) : "",
        date: defaultDate,
        amount: presetInvoice
          ? centsToDecimal(invoiceRemainingCents(presetInvoice))
          : "",
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetInvoice?.id])

  const selectedId = useWatch({ control, name: "sales_invoice_id" })
  const activeInvoice =
    presetInvoice ??
    openInvoices.find((inv) => String(inv.id) === selectedId) ??
    null
  const remaining = activeInvoice ? invoiceRemainingCents(activeInvoice) : 0n

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Catat penerimaan pembayaran</DialogTitle>
          <DialogDescription>
            Catat pembayaran sebagian atau pelunasan dari pelanggan untuk
            invoice AR yang terbuka.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={handleSubmit((values) => {
            save.mutate(
              {
                path: `/sales-invoices/${values.sales_invoice_id}/receipts`,
                body: { date: values.date, amount: values.amount },
              },
              {
                onSuccess: (result) => {
                  onOpenChange(false)
                  onCreated?.(result.data.id)
                },
              }
            )
          })}
        >
          <FieldGroup>
            {presetInvoice ? (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-semibold">{presetInvoice.number}</p>
                <p className="text-xs text-muted-foreground">
                  {invoiceLabel(presetInvoice)} · Sisa tagihan{" "}
                  <span className="font-semibold text-primary tabular-nums">
                    {rupiah(centsToDecimal(remaining))}
                  </span>
                </p>
              </div>
            ) : (
              <Field data-invalid={!!errors.sales_invoice_id}>
                <FieldLabel>Invoice AR terbuka</FieldLabel>
                <FormSelect
                  control={control}
                  name="sales_invoice_id"
                  label="Invoice AR terbuka"
                  placeholder={
                    openInvoices.length
                      ? "Pilih invoice AR yang terbuka"
                      : "Tidak ada invoice AR terbuka"
                  }
                  options={openInvoices.map((inv) => ({
                    value: String(inv.id),
                    label: `${inv.number} · ${invoiceLabel(inv)} (Sisa: ${rupiah(centsToDecimal(invoiceRemainingCents(inv)))})`,
                  }))}
                  afterChange={(value) => {
                    const picked = openInvoices.find(
                      (inv) => String(inv.id) === value
                    )
                    if (picked) {
                      setValue(
                        "amount",
                        centsToDecimal(invoiceRemainingCents(picked))
                      )
                    }
                  }}
                />
                {errors.sales_invoice_id && (
                  <FieldError errors={[errors.sales_invoice_id]} />
                )}
              </Field>
            )}

            <Field data-invalid={!!errors.date}>
              <FieldLabel>Tanggal pembayaran</FieldLabel>
              <FormDatePicker
                control={control}
                name="date"
                label="Tanggal pembayaran"
                placeholder="Pilih tanggal pembayaran"
              />
              {activeInvoice && (
                <FieldDescription>
                  Harus sama dengan atau setelah tanggal invoice (
                  {tanggal(activeInvoice.date)}).
                </FieldDescription>
              )}
              {errors.date && <FieldError errors={[errors.date]} />}
            </Field>

            <Field data-invalid={!!errors.amount}>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel>Nominal diterima (Rp)</FieldLabel>
                {activeInvoice && remaining > 0n && (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() =>
                      setValue("amount", centsToDecimal(remaining), {
                        shouldValidate: true,
                      })
                    }
                  >
                    Isi sisa tagihan ({rupiah(centsToDecimal(remaining))})
                  </Button>
                )}
              </div>
              <FormCurrencyInput
                control={control}
                name="amount"
                required
                placeholder="0"
                ariaLabel="Nominal penerimaan pembayaran dalam Rupiah"
              />
              {errors.amount && <FieldError errors={[errors.amount]} />}
            </Field>
          </FieldGroup>

          <ErrorMessage error={save.error} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={
                save.isPending || (!presetInvoice && openInvoices.length === 0)
              }
            >
              {save.isPending && <Spinner data-icon="inline-start" />}
              {save.isPending ? "Menyimpan…" : "Catat Pembayaran"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
