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
    "Masukkan nominal dengan maksimal dua angka desimal."
  )
  .refine((value) => Number(value) > 0, "Nominal harus lebih besar dari nol.")
const upload = z
  .custom<FileList>()
  .optional()
  .refine(
    (files) => !files?.[0] || files[0].size <= 10 * 1024 * 1024,
    "Ukuran lampiran maksimal 10 MB."
  )
const accepted = ".pdf,.jpg,.jpeg,.png"
const invoiceSchema = z.object({
  invoice_number: z
    .string()
    .trim()
    .min(1, "Masukkan nomor invoice.")
    .max(100),
  invoice_date: z.iso.date("Masukkan tanggal invoice."),
  total_amount: amount,
  attachment: upload,
})
const paymentSchema = z.object({
  payment_date: z.iso.date("Masukkan tanggal pembayaran."),
  amount,
  payment_method: z.enum(["TRANSFER", "CASH", "GIRO"]),
  reference_no: z.string().max(100),
  is_advance: z.boolean(),
  proof: upload,
})
const receiptSchema = z.object({
  received_date: z.iso.date("Masukkan tanggal penerimaan."),
  vendor_delivery_note_no: z.string().max(100),
  quantities: z.record(
    z.string(),
    z
      .string()
      .regex(
        /^$|^\d{1,10}(\.\d{1,2})?$/,
        "Masukkan jumlah dengan maksimal dua angka desimal."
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
      className="flex flex-col gap-5 rounded-xl border border-border/80 bg-muted/20 p-5"
      onSubmit={handleSubmit(({ attachment, ...values }) => {
        const body = new FormData()
        for (const [key, value] of Object.entries(values)) body.set(key, value)
        if (attachment?.[0]) body.set("attachment", attachment[0])
        save.mutate({ path, body }, { onSuccess: () => reset() })
      })}
    >
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-semibold">Catat invoice vendor</h3>
        <p className="text-xs text-muted-foreground">
          Tanggal jatuh tempo dihitung dari tanggal invoice ditambah termin
          pembayaran PO.
        </p>
      </div>
      <FieldGroup className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field data-invalid={!!errors.invoice_number}>
          <FieldLabel>Nomor invoice</FieldLabel>
          <Input
            required
            maxLength={100}
            placeholder="cth. INV/2026/001"
            aria-invalid={!!errors.invoice_number}
            {...register("invoice_number")}
          />
          {errors.invoice_number && (
            <FieldError errors={[errors.invoice_number]} />
          )}
        </Field>
        <Field data-invalid={!!errors.invoice_date}>
          <FieldLabel>Tanggal invoice</FieldLabel>
          <FormDatePicker
            control={control}
            name="invoice_date"
            label="Tanggal invoice"
            placeholder="Pilih tanggal invoice"
          />
          {errors.invoice_date && <FieldError errors={[errors.invoice_date]} />}
        </Field>
        <Field data-invalid={!!errors.total_amount}>
          <FieldLabel>Nominal invoice (Rp)</FieldLabel>
          <FormCurrencyInput
            control={control}
            name="total_amount"
            required
            placeholder="0"
            ariaLabel="Nominal invoice dalam Rupiah"
          />
          {errors.total_amount && <FieldError errors={[errors.total_amount]} />}
        </Field>
        <Field data-invalid={!!errors.attachment}>
          <FieldLabel>Lampiran (PDF/Gambar)</FieldLabel>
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
          {save.isPending ? "Menyimpan…" : "Catat Invoice"}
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
          {preReceipt ? "Catat uang muka (DP)" : "Catat pembayaran"}
        </h4>
        <p className="text-xs text-muted-foreground">
          {preReceipt
            ? isCashTerm
              ? "Termin Tunai/COD mengizinkan pembayaran sebelum barang diterima lengkap dan dicatat dalam riwayat aktivitas."
              : "Barang belum diterima lengkap. Centang Uang Muka (DP) di bawah untuk mencatat pembayaran di muka."
            : "Mendukung pembayaran sebagian maupun pelunasan atas sisa tagihan invoice."}
        </p>
      </div>
      <FieldGroup className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field data-invalid={!!errors.payment_date}>
          <FieldLabel>Tanggal pembayaran</FieldLabel>
          <FormDatePicker
            control={control}
            name="payment_date"
            label="Tanggal pembayaran"
            placeholder="Pilih tanggal pembayaran"
          />
          {errors.payment_date && <FieldError errors={[errors.payment_date]} />}
        </Field>
        <Field data-invalid={!!errors.amount}>
          <FieldLabel>Nominal (Rp)</FieldLabel>
          <FormCurrencyInput
            control={control}
            name="amount"
            required
            placeholder="0"
            ariaLabel="Nominal pembayaran dalam Rupiah"
          />
          {errors.amount && <FieldError errors={[errors.amount]} />}
        </Field>
        <Field>
          <FieldLabel>Metode pembayaran</FieldLabel>
          <FormSelect
            control={control}
            name="payment_method"
            label="Metode pembayaran"
            options={[
              { value: "TRANSFER", label: "Transfer Bank" },
              { value: "CASH", label: "Tunai" },
              { value: "GIRO", label: "Giro" },
            ]}
          />
        </Field>
        <Field>
          <FieldLabel>Nomor referensi</FieldLabel>
          <Input
            maxLength={100}
            placeholder="No. referensi transfer / giro"
            {...register("reference_no")}
          />
        </Field>
        <Field data-invalid={!!errors.proof} className="sm:col-span-2">
          <FieldLabel>Bukti pembayaran (PDF/Gambar)</FieldLabel>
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
              Tandai sebagai Uang Muka (DP) sebelum barang diterima lengkap
            </FieldLabel>
          </Field>
        )}
      </FieldGroup>
      <div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Spinner data-icon="inline-start" />}
          {save.isPending
            ? "Menyimpan…"
            : preReceipt
              ? "Catat Uang Muka"
              : "Catat Pembayaran"}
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
      className="flex flex-col gap-5 rounded-xl border border-border/80 bg-muted/20 p-5"
      onSubmit={handleSubmit(({ quantities, ...values }) => {
        const items = Object.entries(quantities)
          .filter(([, qty]) => Number(qty) > 0)
          .map(([id, qty]) => ({
            purchase_order_item_id: Number(id),
            qty_received: qty,
          }))
        if (!items.length) {
          setError("root", {
            message: "Masukkan jumlah diterima untuk minimal satu item.",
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
        <h3 className="text-sm font-semibold">Catat penerimaan barang (GR)</h3>
        <p className="text-xs text-muted-foreground">
          Masukkan jumlah yang diterima untuk pengiriman sebagian atau lengkap.
        </p>
      </div>
      <FieldGroup className="grid gap-3 sm:grid-cols-2">
        <Field data-invalid={!!errors.received_date}>
          <FieldLabel>Tanggal penerimaan</FieldLabel>
          <FormDatePicker
            control={control}
            name="received_date"
            label="Tanggal penerimaan"
            placeholder="Pilih tanggal penerimaan"
          />
          {errors.received_date && (
            <FieldError errors={[errors.received_date]} />
          )}
        </Field>
        <Field>
          <FieldLabel>Nomor Surat Jalan</FieldLabel>
          <Input
            maxLength={100}
            placeholder="cth. SJ/2026/001"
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
                placeholder={`Sisa: ${remaining}`}
                aria-invalid={!!fieldErr}
                {...register(`quantities.${item.id}`)}
              />
              <FieldDescription className="tabular-nums">
                Dipesan {item.qty} · Diterima {item.qty_received} · Sisa{" "}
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
          {save.isPending ? "Menyimpan…" : "Catat Penerimaan"}
        </Button>
      </div>
    </form>
  )
}
