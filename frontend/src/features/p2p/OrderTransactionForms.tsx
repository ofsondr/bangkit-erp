import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm } from "react-hook-form"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { FormCurrencyInput } from "@/components/layout/CurrencyInput"
import { FormDatePicker } from "@/components/layout/DatePicker"
import { FormSelect } from "@/components/layout/OptionSelect"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { today, unitLabel } from "@/utils/format"
import type { OrderLine, useSave } from "./queries"

type Save = ReturnType<typeof useSave>
const amount = z
  .string()
  .regex(
    /^\d{1,13}(\.\d{1,2})?$/,
    "Enter an amount with up to two decimal places."
  )
  .refine((value) => Number(value) > 0, "The amount must be greater than zero.")
const upload = z
  .custom<FileList>()
  .optional()
  .refine(
    (files) => !files?.[0] || files[0].size <= 10 * 1024 * 1024,
    "Attachments can be up to 10 MB."
  )
const accepted = ".pdf,.jpg,.jpeg,.png"
const invoiceSchema = z.object({
  invoice_number: z
    .string()
    .trim()
    .min(1, "Enter the invoice number.")
    .max(100),
  invoice_date: z.iso.date("Enter the invoice date."),
  total_amount: amount,
  attachment: upload,
})
const paymentSchema = z.object({
  payment_date: z.iso.date("Enter the payment date."),
  amount,
  payment_method: z.enum(["TRANSFER", "CASH", "GIRO"]),
  reference_no: z.string().max(100),
  is_advance: z.boolean(),
  proof: upload,
})
const receiptSchema = z.object({
  received_date: z.iso.date("Enter the receipt date."),
  vendor_delivery_note_no: z.string().max(100),
  quantities: z.record(
    z.string(),
    z
      .string()
      .regex(
        /^$|^\d{1,10}(\.\d{1,2})?$/,
        "Enter a quantity with up to two decimal places."
      )
  ),
})

function remainingQty(qty: string, received: string) {
  const diff = Number(qty) - Number(received)
  if (!Number.isFinite(diff) || diff <= 0) return "0"
  return Number.isInteger(diff) ? String(diff) : diff.toFixed(2)
}

export function InvoiceForm({ path, save }: { path: string; save: Save }) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      invoice_number: "",
      invoice_date: today(),
      total_amount: "",
    },
  })

  return (
    <form
      className="flex flex-col gap-4 rounded-lg border bg-muted/25 p-4"
      onSubmit={handleSubmit(({ attachment, ...values }) => {
        const body = new FormData()
        for (const [key, value] of Object.entries(values)) body.set(key, value)
        if (attachment?.[0]) body.set("attachment", attachment[0])
        save.mutate({ path, body }, { onSuccess: () => reset() })
      })}
    >
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-semibold">Record vendor invoice</h3>
        <p className="text-xs text-muted-foreground">
          Due date is calculated automatically from the invoice date and PO
          payment terms.
        </p>
      </div>
      <FieldGroup className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field data-invalid={!!errors.invoice_number}>
          <FieldLabel>Invoice number</FieldLabel>
          <Input
            required
            maxLength={100}
            placeholder="e.g. INV/2026/001"
            aria-invalid={!!errors.invoice_number}
            {...register("invoice_number")}
          />
          {errors.invoice_number && (
            <FieldError errors={[errors.invoice_number]} />
          )}
        </Field>
        <Field data-invalid={!!errors.invoice_date}>
          <FieldLabel>Invoice date</FieldLabel>
          <FormDatePicker
            control={control}
            name="invoice_date"
            label="Invoice date"
            placeholder="Select invoice date"
          />
          {errors.invoice_date && <FieldError errors={[errors.invoice_date]} />}
        </Field>
        <Field data-invalid={!!errors.total_amount}>
          <FieldLabel>Invoice amount (IDR)</FieldLabel>
          <FormCurrencyInput
            control={control}
            name="total_amount"
            required
            placeholder="0"
            ariaLabel="Invoice amount in IDR"
          />
          {errors.total_amount && <FieldError errors={[errors.total_amount]} />}
        </Field>
        <Field data-invalid={!!errors.attachment}>
          <FieldLabel>Attachment (PDF/Image)</FieldLabel>
          <Input
            type="file"
            accept={accepted}
            aria-invalid={!!errors.attachment}
            {...register("attachment")}
          />
          {errors.attachment && <FieldError errors={[errors.attachment]} />}
        </Field>
      </FieldGroup>
      <div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Spinner data-icon="inline-start" />}
          {save.isPending ? "Recording…" : "Record invoice"}
        </Button>
      </div>
    </form>
  )
}

export function PaymentForm({
  path,
  save,
  preReceipt = false,
  isCashTerm = false,
}: {
  path: string
  save: Save
  preReceipt?: boolean
  isCashTerm?: boolean
}) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      payment_date: today(),
      amount: "",
      payment_method: isCashTerm ? "CASH" : "TRANSFER",
      reference_no: "",
      is_advance: preReceipt,
    },
  })

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={handleSubmit(({ proof, is_advance, ...values }) => {
        const body = new FormData()
        for (const [key, value] of Object.entries(values)) body.set(key, value)
        body.set("is_advance", is_advance ? "1" : "0")
        if (proof?.[0]) body.set("proof", proof[0])
        save.mutate({ path, body }, { onSuccess: () => reset() })
      })}
    >
      <Separator />
      <div className="flex flex-col gap-0.5">
        <h4 className="text-sm font-semibold">
          {preReceipt ? "Record advance payment / DP" : "Record payment"}
        </h4>
        <p className="text-xs text-muted-foreground">
          {preReceipt
            ? isCashTerm
              ? "Cash / COD term allows settlement before full goods receipt and is logged in the audit trail."
              : "Goods are not yet fully received. Tick Advance Payment / DP below to log a down payment."
            : "Supports partial or full settlement against the remaining invoice balance."}
        </p>
      </div>
      <FieldGroup className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field data-invalid={!!errors.payment_date}>
          <FieldLabel>Payment date</FieldLabel>
          <FormDatePicker
            control={control}
            name="payment_date"
            label="Payment date"
            placeholder="Select payment date"
          />
          {errors.payment_date && <FieldError errors={[errors.payment_date]} />}
        </Field>
        <Field data-invalid={!!errors.amount}>
          <FieldLabel>Amount (IDR)</FieldLabel>
          <FormCurrencyInput
            control={control}
            name="amount"
            required
            placeholder="0"
            ariaLabel="Payment amount in IDR"
          />
          {errors.amount && <FieldError errors={[errors.amount]} />}
        </Field>
        <Field>
          <FieldLabel>Payment method</FieldLabel>
          <FormSelect
            control={control}
            name="payment_method"
            label="Payment method"
            options={[
              { value: "TRANSFER", label: "Bank transfer" },
              { value: "CASH", label: "Cash" },
              { value: "GIRO", label: "Giro" },
            ]}
          />
        </Field>
        <Field>
          <FieldLabel>Reference number</FieldLabel>
          <Input
            maxLength={100}
            placeholder="Bank transfer / giro ref"
            {...register("reference_no")}
          />
        </Field>
        <Field data-invalid={!!errors.proof} className="sm:col-span-2">
          <FieldLabel>Proof of payment (PDF/Image)</FieldLabel>
          <Input
            type="file"
            accept={accepted}
            aria-invalid={!!errors.proof}
            {...register("proof")}
          />
          {errors.proof && <FieldError errors={[errors.proof]} />}
        </Field>
        {preReceipt && (
          <Field orientation="horizontal" className="sm:col-span-full">
            <Controller
              control={control}
              name="is_advance"
              render={({ field }) => (
                <Checkbox
                  id={`advance-${path}`}
                  checked={field.value}
                  onCheckedChange={(checked) => field.onChange(Boolean(checked))}
                />
              )}
            />
            <FieldLabel htmlFor={`advance-${path}`} className="font-normal">
              Mark as Advance Payment / DP (before full goods receipt)
            </FieldLabel>
          </Field>
        )}
      </FieldGroup>
      <div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Spinner data-icon="inline-start" />}
          {save.isPending
            ? "Recording…"
            : preReceipt
              ? "Record advance payment"
              : "Record payment"}
        </Button>
      </div>
    </form>
  )
}

export function ReceiptForm({
  lines,
  path,
  save,
}: {
  lines: OrderLine[]
  path: string
  save: Save
}) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(receiptSchema),
    defaultValues: {
      received_date: today(),
      vendor_delivery_note_no: "",
      quantities: {},
    },
    shouldUnregister: true,
  })
  const pendingLines = lines.filter(
    (item) => Number(item.qty) > Number(item.qty_received)
  )

  return (
    <form
      className="flex flex-col gap-4 rounded-lg border bg-muted/25 p-4"
      onSubmit={handleSubmit(({ quantities, ...values }) => {
        const items = Object.entries(quantities)
          .filter(([, qty]) => Number(qty) > 0)
          .map(([id, qty]) => ({
            purchase_order_item_id: Number(id),
            qty_received: qty,
          }))
        if (!items.length) {
          setError("root", {
            message: "Enter a received quantity for at least one item.",
          })
          return
        }
        save.mutate(
          { path, body: { ...values, items } },
          { onSuccess: () => reset() }
        )
      })}
    >
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-semibold">Record goods receipt</h3>
        <p className="text-xs text-muted-foreground">
          Enter received quantities for partial or complete delivery.
        </p>
      </div>
      <FieldGroup className="grid gap-3 sm:grid-cols-2">
        <Field data-invalid={!!errors.received_date}>
          <FieldLabel>Receipt date</FieldLabel>
          <FormDatePicker
            control={control}
            name="received_date"
            label="Receipt date"
            placeholder="Select receipt date"
          />
          {errors.received_date && (
            <FieldError errors={[errors.received_date]} />
          )}
        </Field>
        <Field>
          <FieldLabel>Delivery note (Surat Jalan)</FieldLabel>
          <Input
            maxLength={100}
            placeholder="e.g. SJ/2026/001"
            {...register("vendor_delivery_note_no")}
          />
        </Field>
        {pendingLines.map((item) => {
          const remaining = remainingQty(item.qty, item.qty_received)
          const fieldErr = errors.quantities?.[item.id]
          return (
            <Field key={item.id} data-invalid={!!fieldErr}>
              <FieldLabel>
                {item.item_name} ({unitLabel(item.uom)})
              </FieldLabel>
              <Input
                inputMode="decimal"
                placeholder={`Remaining: ${remaining}`}
                aria-invalid={!!fieldErr}
                {...register(`quantities.${item.id}`)}
              />
              <FieldDescription className="tabular-nums">
                Ordered {item.qty} · Received {item.qty_received} · Remaining{" "}
                {remaining} {unitLabel(item.uom)}
              </FieldDescription>
              {fieldErr && <FieldError errors={[fieldErr]} />}
            </Field>
          )
        })}
      </FieldGroup>
      {errors.root?.message && (
        <p role="alert" className="text-sm text-destructive">
          {errors.root.message}
        </p>
      )}
      <div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Spinner data-icon="inline-start" />}
          {save.isPending ? "Recording…" : "Record receipt"}
        </Button>
      </div>
    </form>
  )
}
