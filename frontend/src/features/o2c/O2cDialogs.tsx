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
    .min(1, "Enter customer name.")
    .max(150, "Maximum 150 characters."),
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
          <DialogTitle>New customer</DialogTitle>
          <DialogDescription>
            Add an external customer for the active business unit. Intercompany
            customers are created automatically when converting an incoming PO.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={handleSubmit((values) => {
            save.mutate(
              {
                path: "/customers",
                body: { name: values.name },
                successMessage: `Customer "${values.name}" added`,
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
              <FieldLabel htmlFor="customer-name">Customer name</FieldLabel>
              <Input
                id="customer-name"
                required
                maxLength={150}
                placeholder="e.g. Restoran Nusantara"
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
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Spinner data-icon="inline-start" />}
              {save.isPending ? "Saving…" : "Add customer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const convertPoSchema = z.object({
  purchase_order_id: z.string().min(1, "Select an intercompany PO."),
  date: z.iso.date("Select sales order date."),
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
          <DialogTitle>Convert intercompany PO to Sales Order</DialogTitle>
          <DialogDescription>
            Creates a linked Sales Order in the active PT with line items and
            tax copied from the approved intercompany PO.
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
                  {presetOrder.buyer_name ?? "Intercompany buyer"} · PO date{" "}
                  {tanggal(presetOrder.order_date)} ·{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {rupiah(presetOrder.total_amount)}
                  </span>
                </p>
              </div>
            ) : (
              <Field data-invalid={!!errors.purchase_order_id}>
                <FieldLabel>Approved intercompany PO</FieldLabel>
                <FormSelect
                  control={control}
                  name="purchase_order_id"
                  label="Approved intercompany PO"
                  placeholder={
                    inbox.isPending
                      ? "Loading inbox…"
                      : eligiblePos.length
                        ? "Select a PO to convert"
                        : "No unconverted intercompany POs"
                  }
                  options={eligiblePos.map((po) => ({
                    value: String(po.id),
                    label: `${po.po_number} · ${po.buyer_name ?? "Buyer"} (${rupiah(po.total_amount)})`,
                  }))}
                />
                {!inbox.isPending && eligiblePos.length === 0 && (
                  <FieldDescription>
                    Incoming approved POs from PT Bangkit Mitra Unggas appear
                    when a production PT (BSSP, GSS, MMM) is selected.
                  </FieldDescription>
                )}
                {errors.purchase_order_id && (
                  <FieldError errors={[errors.purchase_order_id]} />
                )}
              </Field>
            )}

            <Field data-invalid={!!errors.date}>
              <FieldLabel>Sales Order date</FieldLabel>
              <FormDatePicker
                control={control}
                name="date"
                label="Sales Order date"
                placeholder="Select date"
              />
              {activePo && (
                <FieldDescription>
                  Must be on or after PO date ({tanggal(activePo.order_date)}).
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
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                save.isPending || (!presetOrder && eligiblePos.length === 0)
              }
            >
              {save.isPending && <Spinner data-icon="inline-start" />}
              {save.isPending ? "Converting…" : "Convert to Sales Order"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const deliverySchema = z.object({
  sales_order_id: z.string().min(1, "Select a Sales Order."),
  date: z.iso.date("Select delivery date."),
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
          <DialogTitle>Record delivery (DO)</DialogTitle>
          <DialogDescription>
            Issue a Delivery Order for an open Sales Order. Each Sales Order has
            one delivery record.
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
                  {customerName(presetOrder.customer_id)} · SO date{" "}
                  {tanggal(presetOrder.date)} ·{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {rupiah(presetOrder.total_amount)}
                  </span>
                </p>
              </div>
            ) : (
              <Field data-invalid={!!errors.sales_order_id}>
                <FieldLabel>Open Sales Order</FieldLabel>
                <FormSelect
                  control={control}
                  name="sales_order_id"
                  label="Open Sales Order"
                  placeholder={
                    unshippedOrders.length
                      ? "Select a Sales Order"
                      : "All Sales Orders are already delivered"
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
              <FieldLabel>Delivery date</FieldLabel>
              <FormDatePicker
                control={control}
                name="date"
                label="Delivery date"
                placeholder="Select delivery date"
              />
              {activeOrder && (
                <FieldDescription>
                  Must be on or after Sales Order date (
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
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                save.isPending || (!presetOrder && unshippedOrders.length === 0)
              }
            >
              {save.isPending && <Spinner data-icon="inline-start" />}
              {save.isPending ? "Recording…" : "Record delivery"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const returnSchema = z.object({
  shipment_id: z.string().min(1, "Select a delivery."),
  date: z.iso.date("Select return date."),
  reason: z
    .string()
    .trim()
    .min(1, "Enter return reason.")
    .max(255, "Maximum 255 characters."),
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
          <DialogTitle>Record sales return (before invoice)</DialogTitle>
          <DialogDescription>
            Records a full delivery return prior to invoicing. Once returned, an
            AR invoice can no longer be issued for this delivery.
          </DialogDescription>
        </DialogHeader>
        <Alert variant="destructive">
          <AlertTriangle aria-hidden />
          <AlertDescription>
            Returns are final and only permitted before an AR invoice is issued.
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
                  {shipmentLabel(presetShipment)} · Delivered{" "}
                  {tanggal(presetShipment.date)}
                </p>
              </div>
            ) : (
              <Field data-invalid={!!errors.shipment_id}>
                <FieldLabel>Delivery (uninvoiced)</FieldLabel>
                <FormSelect
                  control={control}
                  name="shipment_id"
                  label="Delivery"
                  placeholder={
                    pendingShipments.length
                      ? "Select an uninvoiced delivery"
                      : "No deliveries eligible for return"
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
              <FieldLabel>Return date</FieldLabel>
              <FormDatePicker
                control={control}
                name="date"
                label="Return date"
                placeholder="Select return date"
              />
              {activeShipment && (
                <FieldDescription>
                  Must be on or after delivery date (
                  {tanggal(activeShipment.date)}).
                </FieldDescription>
              )}
              {errors.date && <FieldError errors={[errors.date]} />}
            </Field>

            <Field data-invalid={!!errors.reason}>
              <FieldLabel htmlFor="return-reason">Return reason</FieldLabel>
              <Textarea
                id="return-reason"
                rows={3}
                maxLength={255}
                required
                placeholder="e.g. Delivery rejected by customer due to temperature / quality issue"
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
              Cancel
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
              {save.isPending ? "Recording…" : "Confirm return"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const invoiceSchema = z
  .object({
    shipment_id: z.string().min(1, "Select a delivery."),
    date: z.iso.date("Select invoice date."),
    due_date: z.iso.date("Select due date."),
  })
  .refine((values) => values.due_date >= values.date, {
    path: ["due_date"],
    message: "Due date must be on or after invoice date.",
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
          <DialogTitle>Issue AR invoice</DialogTitle>
          <DialogDescription>
            Creates an Accounts Receivable invoice using the Sales Order total.
            Deliveries that were returned cannot be invoiced.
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
                  {shipmentLabel(presetShipment)} · Delivered{" "}
                  {tanggal(presetShipment.date)}
                </p>
              </div>
            ) : (
              <Field data-invalid={!!errors.shipment_id}>
                <FieldLabel>Delivery (pending invoice)</FieldLabel>
                <FormSelect
                  control={control}
                  name="shipment_id"
                  label="Delivery"
                  placeholder={
                    pendingShipments.length
                      ? "Select a delivery"
                      : "No deliveries awaiting invoice"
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
                <FieldLabel>Invoice date</FieldLabel>
                <FormDatePicker
                  control={control}
                  name="date"
                  label="Invoice date"
                  placeholder="Select invoice date"
                />
                {activeShipment && (
                  <FieldDescription>
                    On or after {tanggal(activeShipment.date)}.
                  </FieldDescription>
                )}
                {errors.date && <FieldError errors={[errors.date]} />}
              </Field>

              <Field data-invalid={!!errors.due_date}>
                <FieldLabel>Due date</FieldLabel>
                <FormDatePicker
                  control={control}
                  name="due_date"
                  label="Due date"
                  placeholder="Select due date"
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
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                save.isPending ||
                (!presetShipment && pendingShipments.length === 0)
              }
            >
              {save.isPending && <Spinner data-icon="inline-start" />}
              {save.isPending ? "Issuing…" : "Issue AR invoice"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const receiptSchema = z.object({
  sales_invoice_id: z.string().min(1, "Select an AR invoice."),
  date: z.iso.date("Select payment date."),
  amount: z
    .string()
    .regex(
      /^\d{1,13}(\.\d{1,2})?$/,
      "Enter an amount with up to two decimal places."
    )
    .refine((value) => Number(value) > 0, "Amount must be greater than zero."),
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
          <DialogTitle>Record payment receipt</DialogTitle>
          <DialogDescription>
            Record partial or full customer payment against an open AR invoice.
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
                  {invoiceLabel(presetInvoice)} · Outstanding{" "}
                  <span className="font-semibold text-primary tabular-nums">
                    {rupiah(centsToDecimal(remaining))}
                  </span>
                </p>
              </div>
            ) : (
              <Field data-invalid={!!errors.sales_invoice_id}>
                <FieldLabel>Open AR invoice</FieldLabel>
                <FormSelect
                  control={control}
                  name="sales_invoice_id"
                  label="Open AR invoice"
                  placeholder={
                    openInvoices.length
                      ? "Select an open AR invoice"
                      : "No open AR invoices"
                  }
                  options={openInvoices.map((inv) => ({
                    value: String(inv.id),
                    label: `${inv.number} · ${invoiceLabel(inv)} (Rem: ${rupiah(centsToDecimal(invoiceRemainingCents(inv)))})`,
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
              <FieldLabel>Payment date</FieldLabel>
              <FormDatePicker
                control={control}
                name="date"
                label="Payment date"
                placeholder="Select payment date"
              />
              {activeInvoice && (
                <FieldDescription>
                  Must be on or after invoice date ({tanggal(activeInvoice.date)}
                  ).
                </FieldDescription>
              )}
              {errors.date && <FieldError errors={[errors.date]} />}
            </Field>

            <Field data-invalid={!!errors.amount}>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel>Receipt amount (IDR)</FieldLabel>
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
                    Fill remaining ({rupiah(centsToDecimal(remaining))})
                  </Button>
                )}
              </div>
              <FormCurrencyInput
                control={control}
                name="amount"
                required
                placeholder="0"
                ariaLabel="Payment receipt amount in IDR"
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
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                save.isPending || (!presetInvoice && openInvoices.length === 0)
              }
            >
              {save.isPending && <Spinner data-icon="inline-start" />}
              {save.isPending ? "Recording…" : "Record receipt"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
