import { useMemo, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm, useWatch } from "react-hook-form"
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
import { FormSelect, OptionSelect } from "@/components/layout/OptionSelect"
import { VatBadge } from "@/components/layout/VatBadge"
import { Separator } from "@/components/ui/separator"
import { rupiah, today, unitLabel } from "@/utils/format"
import {
  centsToDecimalString,
  computeVatCents,
  isVatCode,
  parseDecimalToCents,
  VAT_OPTIONS,
  type VatCode,
} from "@/utils/vat"
import type { Order, OrderLine, useSave } from "./queries"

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
  tax_invoice_number: z.string().trim().max(60, "Maksimal 60 karakter."),
  tax_invoice_date: z.string(),
  input_tax_creditable: z.boolean(),
  is_advance: z.boolean(),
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

type AllocationDraft = {
  gross: string
  override: boolean
  tax_code: VatCode
  subtotal: string
  tax_reason: string
}

function remainingQty(qty: string, received: string) {
  const diff = Number(qty) - Number(received)
  if (!Number.isFinite(diff) || diff <= 0) return "0"
  return Number.isInteger(diff) ? String(diff) : diff.toFixed(2)
}

function deriveSubtotalCentsFromGross(grossCents: bigint, code: VatCode): bigint {
  if (grossCents <= 0n) return 0n
  if (code === "STANDARD") {
    return (grossCents * 100n + 55n) / 111n
  }
  if (code === "LUXURY") {
    return (grossCents * 100n + 56n) / 112n
  }
  return grossCents
}

export function InvoiceForm({
  order,
  path,
  save,
}: {
  order: Order
  path: string
  save: Save
}) {
  const hasVatLines =
    order.items.length > 0 && order.items.every((line) => Boolean(line.tax_code))

  const isPreReceiptOrder = order.status === "APPROVED"
  const { remainingPoCents, remainingByLine, billedTotalCents } = useMemo(() => {
    const billed = (order.invoices ?? []).reduce(
      (sum, inv) => sum + parseDecimalToCents(inv.total_amount),
      0n
    )
    const poTotal = parseDecimalToCents(order.total_amount)
    const priorByLine = new Map<number, bigint>()
    for (const inv of order.invoices ?? []) {
      for (const part of inv.tax_lines ?? []) {
        const prev = priorByLine.get(part.purchase_order_item_id) ?? 0n
        priorByLine.set(
          part.purchase_order_item_id,
          prev + parseDecimalToCents(part.gross)
        )
      }
    }
    const map = new Map<number, bigint>()
    for (const line of order.items) {
      const lineGross =
        parseDecimalToCents(line.subtotal) +
        parseDecimalToCents(line.tax_amount)
      const rem = lineGross - (priorByLine.get(line.id) ?? 0n)
      map.set(line.id, rem > 0n ? rem : 0n)
    }
    const remPo = poTotal - billed
    return {
      billedTotalCents: billed,
      remainingPoCents: remPo > 0n ? remPo : 0n,
      remainingByLine: map,
    }
  }, [order])

  const defaultTaxable = parseDecimalToCents(order.tax_amount) > 0n

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      invoice_number: "",
      invoice_date: today(),
      total_amount:
        remainingPoCents > 0n ? centsToDecimalString(remainingPoCents) : "",
      tax_invoice_number: "",
      tax_invoice_date: "",
      input_tax_creditable: defaultTaxable,
      is_advance: isPreReceiptOrder,
    },
  })

  const watchedTotal = useWatch({ control, name: "total_amount" })
  const enteredTotalCents = parseDecimalToCents(watchedTotal)
  const isPartialInvoice =
    hasVatLines &&
    enteredTotalCents > 0n &&
    billedTotalCents + enteredTotalCents < parseDecimalToCents(order.total_amount)
  const requiresAllocation = isPartialInvoice && order.items.length > 1

  const [showAllocations, setShowAllocations] = useState(false)
  const [allocations, setAllocations] = useState<
    Record<number, AllocationDraft>
  >(() => {
    const initial: Record<number, AllocationDraft> = {}
    for (const line of order.items) {
      const rem = remainingByLine.get(line.id) ?? 0n
      const code: VatCode = isVatCode(line.tax_code)
        ? line.tax_code
        : "STANDARD"
      initial[line.id] = {
        gross: rem > 0n ? centsToDecimalString(rem) : "0.00",
        override: false,
        tax_code: code,
        subtotal: centsToDecimalString(deriveSubtotalCentsFromGross(rem, code)),
        tax_reason: "",
      }
    }
    return initial
  })

  const allocationActive = hasVatLines && (requiresAllocation || showAllocations)

  function updateAllocation(
    lineId: number,
    patch: Partial<AllocationDraft>
  ) {
    clearErrors("root")
    setAllocations((prev) => {
      const current = prev[lineId] ?? {
        gross: "0.00",
        override: false,
        tax_code: "STANDARD" as VatCode,
        subtotal: "0.00",
        tax_reason: "",
      }
      const next = { ...current, ...patch }
      if (next.override && ("subtotal" in patch || "tax_code" in patch || patch.override === true)) {
        const subCents = parseDecimalToCents(next.subtotal)
        const calc = computeVatCents(subCents, next.tax_code)
        next.gross = centsToDecimalString(calc.grossCents)
      }
      return { ...prev, [lineId]: next }
    })
  }

  const allocationSummary = useMemo(() => {
    let gross = 0n
    let dpp = 0n
    let tax = 0n
    for (const line of order.items) {
      const draft = allocations[line.id]
      if (!draft) continue
      const g = parseDecimalToCents(draft.gross)
      if (g <= 0n) continue
      gross += g
      if (draft.override) {
        const calc = computeVatCents(
          parseDecimalToCents(draft.subtotal),
          draft.tax_code
        )
        dpp += calc.dppCents
        tax += calc.taxCents
      } else {
        const lineGross =
          parseDecimalToCents(line.subtotal) +
          parseDecimalToCents(line.tax_amount)
        if (lineGross > 0n) {
          const lineDpp = parseDecimalToCents(line.dpp)
          const lineTax = parseDecimalToCents(line.tax_amount)
          dpp += (lineDpp * g + lineGross / 2n) / lineGross
          tax += (lineTax * g + lineGross / 2n) / lineGross
        }
      }
    }
    return { gross, dpp, tax }
  }, [allocations, order.items])

  return (
    <form
      className="surface-inset flex flex-col gap-4 p-4"
      onSubmit={handleSubmit(
        ({
          attachment,
          input_tax_creditable,
          is_advance,
          tax_invoice_number,
          tax_invoice_date,
          ...values
        }) => {
          const body = new FormData()
          for (const [key, value] of Object.entries(values))
            body.set(key, value)
          body.set("input_tax_creditable", input_tax_creditable ? "1" : "0")
          body.set("is_advance", is_advance ? "1" : "0")
          if (tax_invoice_number.trim()) {
            body.set("tax_invoice_number", tax_invoice_number.trim())
          }
          if (tax_invoice_date) {
            body.set("tax_invoice_date", tax_invoice_date)
          }
          if (attachment?.[0]) body.set("attachment", attachment[0])

          if (allocationActive) {
            const entries: {
              purchase_order_item_id: number
              gross: string
              tax_code?: VatCode
              tax_reason?: string
              subtotal?: string
            }[] = []
            for (const line of order.items) {
              const draft = allocations[line.id]
              if (!draft) continue
              const gCents = parseDecimalToCents(draft.gross)
              if (gCents <= 0n) continue
              if (draft.override) {
                if (!draft.tax_reason.trim()) {
                  setError("root", {
                    message: `Alasan override PPN wajib diisi untuk item ${line.item_name}.`,
                  })
                  return
                }
                const calc = computeVatCents(
                  parseDecimalToCents(draft.subtotal),
                  draft.tax_code
                )
                if (calc.grossCents !== gCents) {
                  setError("root", {
                    message: `Nilai bruto override untuk ${line.item_name} harus sama dengan subtotal + PPN.`,
                  })
                  return
                }
                entries.push({
                  purchase_order_item_id: line.id,
                  gross: centsToDecimalString(gCents),
                  tax_code: draft.tax_code,
                  tax_reason: draft.tax_reason.trim(),
                  subtotal: centsToDecimalString(calc.subtotalCents),
                })
              } else {
                entries.push({
                  purchase_order_item_id: line.id,
                  gross: centsToDecimalString(gCents),
                })
              }
            }
            if (!entries.length) {
              setError("root", {
                message:
                  "Isi minimal satu alokasi baris PO untuk invoice ini.",
              })
              return
            }
            const totalAllocated = entries.reduce(
              (sum, entry) => sum + parseDecimalToCents(entry.gross),
              0n
            )
            if (totalAllocated !== enteredTotalCents) {
              setError("root", {
                message: `Total alokasi baris (${rupiah(centsToDecimalString(totalAllocated))}) harus sama dengan nominal invoice (${rupiah(values.total_amount)}).`,
              })
              return
            }
            entries.forEach((entry, index) => {
              body.set(
                `allocations[${index}][purchase_order_item_id]`,
                String(entry.purchase_order_item_id)
              )
              body.set(`allocations[${index}][gross]`, entry.gross)
              if (entry.tax_code) {
                body.set(`allocations[${index}][tax_code]`, entry.tax_code)
                body.set(
                  `allocations[${index}][tax_reason]`,
                  entry.tax_reason ?? ""
                )
                body.set(
                  `allocations[${index}][subtotal]`,
                  entry.subtotal ?? "0.00"
                )
              }
            })
          }

          save.mutate(
            { path, body },
            {
              onSuccess: () => {
                reset()
                setShowAllocations(false)
              },
            }
          )
        }
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h3 className="text-sm font-semibold">Catat invoice vendor</h3>
          <p className="text-xs text-muted-foreground">
            Tanggal jatuh tempo dihitung dari tanggal invoice ditambah termin
            pembayaran PO. Masa pajak PPN mengikuti tanggal Faktur Pajak jika
            diisi.
          </p>
        </div>
        {remainingPoCents > 0n && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs"
            onClick={() =>
              setValue(
                "total_amount",
                centsToDecimalString(remainingPoCents),
                { shouldValidate: true }
              )
            }
          >
            Isi sisa PO ({rupiah(centsToDecimalString(remainingPoCents))})
          </Button>
        )}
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

        <Field data-invalid={!!errors.tax_invoice_number} className="sm:col-span-1 lg:col-span-2">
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
        <Field className="sm:col-span-1 lg:col-span-2">
          <FieldLabel>Tanggal Faktur Pajak (opsional)</FieldLabel>
          <FormDatePicker
            control={control}
            name="tax_invoice_date"
            label="Tanggal Faktur Pajak"
            placeholder="Sama dengan tanggal invoice jika kosong"
            clearable
          />
        </Field>

        <Field orientation="horizontal" className="sm:col-span-full">
          <Controller
            control={control}
            name="is_advance"
            render={({ field }) => (
              <Checkbox
                id={`advance-inv-${path}`}
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(Boolean(checked))}
              />
            )}
          />
          <div className="flex flex-col gap-0.5">
            <FieldLabel htmlFor={`advance-inv-${path}`} className="font-medium">
              Invoice Uang Muka / DP (sebelum penerimaan barang)
            </FieldLabel>
            <FieldDescription>
              Invoice reguler wajib sesuai nilai penerimaan barang/jasa (3-way
              matching). Centang opsi ini hanya untuk tagihan uang muka (DP).
            </FieldDescription>
          </div>
        </Field>

        <Field orientation="horizontal" className="sm:col-span-full">
          <Controller
            control={control}
            name="input_tax_creditable"
            render={({ field }) => (
              <Checkbox
                id={`creditable-${path}`}
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(Boolean(checked))}
              />
            )}
          />
          <div className="flex flex-col gap-0.5">
            <FieldLabel htmlFor={`creditable-${path}`} className="font-medium">
              PPN Masukan dapat dikreditkan
            </FieldLabel>
            <FieldDescription>
              Centang jika Faktur Pajak vendor valid dan dapat dikreditkan dalam
              rekap PPN masa pajak di menu Closing.
            </FieldDescription>
          </div>
        </Field>
      </FieldGroup>

      {hasVatLines && (
        <div className="surface-subcard flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-semibold text-foreground">
                Rincian &amp; penyesuaian PPN per baris PO
              </span>
              <span className="text-xs text-muted-foreground">
                {requiresAllocation
                  ? "Wajib diisi karena ini invoice sebagian pada PO dengan lebih dari satu baris item."
                  : "Opsional untuk invoice penuh. Buka jika perlu mengubah kode PPN pada invoice vendor."}
              </span>
            </div>
            {!requiresAllocation && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowAllocations((prev) => !prev)}
              >
                {showAllocations ? "Sembunyikan" : "Sesuaikan PPN"}
              </Button>
            )}
          </div>

          {allocationActive && (
            <div className="flex flex-col gap-3 pt-1">
              {order.items.map((line) => {
                const rem = remainingByLine.get(line.id) ?? 0n
                const draft = allocations[line.id]
                if (!draft) return null
                const lineCode: VatCode = isVatCode(line.tax_code)
                  ? line.tax_code
                  : "STANDARD"
                const overrideCalc = draft.override
                  ? computeVatCents(
                      parseDecimalToCents(draft.subtotal),
                      draft.tax_code
                    )
                  : null

                return (
                  <div
                    key={line.id}
                    className="surface-inset flex flex-col gap-3 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold">
                          {line.item_name}
                        </span>
                        <VatBadge code={lineCode} compact />
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        Sisa baris:{" "}
                        <span className="font-medium text-foreground">
                          {rupiah(centsToDecimalString(rem))}
                        </span>
                      </span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <Field>
                        <FieldLabel>Nilai tagih bruto (Rp)</FieldLabel>
                        <Input
                          inputMode="decimal"
                          value={draft.gross}
                          disabled={draft.override}
                          onChange={(e) =>
                            updateAllocation(line.id, { gross: e.target.value })
                          }
                        />
                      </Field>
                      <Field orientation="horizontal" className="items-end pb-2">
                        <Checkbox
                          id={`override-line-${line.id}`}
                          checked={draft.override}
                          onCheckedChange={(checked) => {
                            const nextOverride = Boolean(checked)
                            const grossCents = parseDecimalToCents(draft.gross)
                            updateAllocation(line.id, {
                              override: nextOverride,
                              subtotal: centsToDecimalString(
                                deriveSubtotalCentsFromGross(
                                  grossCents,
                                  draft.tax_code
                                )
                              ),
                            })
                          }}
                        />
                        <FieldLabel
                          htmlFor={`override-line-${line.id}`}
                          className="text-xs font-normal"
                        >
                          Ubah kode PPN di invoice ini
                        </FieldLabel>
                      </Field>
                      {draft.override && (
                        <Field>
                          <FieldLabel>Kode PPN baru</FieldLabel>
                          <OptionSelect
                            label="Kode PPN baru"
                            value={draft.tax_code}
                            options={VAT_OPTIONS}
                            onChange={(val) =>
                              updateAllocation(line.id, {
                                tax_code: val as VatCode,
                              })
                            }
                          />
                        </Field>
                      )}
                    </div>

                    {draft.override && overrideCalc && (
                      <div className="grid gap-3 rounded-lg border-0 bg-warning-surface/70 p-3 ring-1 ring-warning-border ring-inset sm:grid-cols-3">
                        <Field>
                          <FieldLabel>Subtotal sebelum PPN (Rp)</FieldLabel>
                          <Input
                            inputMode="decimal"
                            value={draft.subtotal}
                            onChange={(e) =>
                              updateAllocation(line.id, {
                                subtotal: e.target.value,
                              })
                            }
                          />
                          <FieldDescription className="tabular-nums">
                            DPP {rupiah(centsToDecimalString(overrideCalc.dppCents))}{" "}
                            · PPN{" "}
                            {rupiah(centsToDecimalString(overrideCalc.taxCents))}
                          </FieldDescription>
                        </Field>
                        <Field className="sm:col-span-2">
                          <FieldLabel>Alasan penyesuaian PPN</FieldLabel>
                          <Input
                            required
                            maxLength={255}
                            placeholder="cth. Faktur pajak vendor menggunakan kode PPN umum 11%"
                            value={draft.tax_reason}
                            onChange={(e) =>
                              updateAllocation(line.id, {
                                tax_reason: e.target.value,
                              })
                            }
                          />
                        </Field>
                      </div>
                    )}
                  </div>
                )
              })}

              <div className="surface-inset flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs tabular-nums">
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    Estimasi DPP:{" "}
                    <strong className="text-foreground">
                      {rupiah(centsToDecimalString(allocationSummary.dpp))}
                    </strong>
                  </span>
                  <span>
                    Estimasi PPN:{" "}
                    <strong className="text-foreground">
                      {rupiah(centsToDecimalString(allocationSummary.tax))}
                    </strong>
                  </span>
                  <span>
                    Total alokasi:{" "}
                    <strong
                      className={
                        allocationSummary.gross === enteredTotalCents
                          ? "text-primary"
                          : "text-destructive"
                      }
                    >
                      {rupiah(centsToDecimalString(allocationSummary.gross))}
                    </strong>
                  </span>
                </div>
                {allocationSummary.gross !== enteredTotalCents && (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() =>
                      setValue(
                        "total_amount",
                        centsToDecimalString(allocationSummary.gross),
                        { shouldValidate: true }
                      )
                    }
                  >
                    Samakan nominal invoice
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {errors.root?.message && (
        <p role="alert" className="text-sm text-destructive">
          {errors.root.message}
        </p>
      )}

      <div>
        <Button type="submit" loading={save.isPending}>
          Catat Invoice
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
        <Button type="submit" loading={save.isPending}>
          {preReceipt ? "Catat Uang Muka" : "Catat Pembayaran"}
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
      className="surface-inset flex flex-col gap-4 p-4"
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
        <Button type="submit" loading={save.isPending}>
          Catat Penerimaan
        </Button>
      </div>
    </form>
  )
}
