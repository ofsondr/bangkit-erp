import { useEffect } from "react"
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
import { FormSelect } from "@/components/layout/OptionSelect"
import { AlertTriangle } from "reicon-react"
import { rupiah, tanggal, today } from "@/utils/format"
import { type List, type OrderSummary, useUnitData } from "@/features/p2p/queries"
import {
  centsToDecimal,
  invoiceRemainingCents,
  type SalesInvoice,
  type SalesOrder,
  type Shipment,
  useO2cSave,
} from "./queries"

const customerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Masukkan nama pelanggan.")
    .max(150, "Maksimal 150 karakter."),
})

export function CreateCustomerDialog({
  unit,
  open,
  onOpenChange,
  onCreated,
}: {
  unit: number
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: (customerId: number) => void
}) {
  const save = useO2cSave(unit)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(customerSchema),
    defaultValues: { name: "" },
  })

  useEffect(() => {
    if (open) {
      save.reset()
      reset({ name: "" })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pelanggan baru</DialogTitle>
          <DialogDescription>
            Tambahkan pembeli eksternal untuk PT aktif.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={handleSubmit((values) => {
            save.mutate(
              {
                path: "/customers",
                body: { name: values.name },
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
          <FieldGroup>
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
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Spinner data-icon="inline-start" />}
              {save.isPending ? "Menyimpan…" : "Tambah Pelanggan"}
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
  const {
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
          <DialogTitle>Terbitkan invoice AR</DialogTitle>
          <DialogDescription>
            Membuat invoice piutang (AR) mengikuti total Sales Order. Pengiriman
            yang sudah diretur tidak dapat ditagihkan.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={handleSubmit((values) => {
            save.mutate(
              {
                path: `/shipments/${values.shipment_id}/sales-invoices`,
                body: { date: values.date, due_date: values.due_date },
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
                      ? "Pilih pengiriman"
                      : "Tidak ada pengiriman yang menunggu invoice"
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
