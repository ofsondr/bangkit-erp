import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { Plus, Save, Trash2 } from "reicon-react"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { FormCurrencyInput } from "@/components/layout/CurrencyInput"
import { FormDatePicker } from "@/components/layout/DatePicker"
import { ErrorMessage } from "@/components/layout/feedback"
import { FormSelect } from "@/components/layout/OptionSelect"
import { InfoTooltip } from "@/components/layout/PageGuide"
import { VatBadge } from "@/components/layout/VatBadge"
import type { MasterData } from "@/features/master-data/queries"
import { rupiah, today, unitLabel } from "@/utils/format"
import {
  centsToDecimalString,
  computeVatCents,
  defaultItemTaxCode,
  needsSkuVerificationNote,
  POULTRY_EXEMPT_SKU_NOTE,
  VAT_CODE_META,
  VAT_CODES,
  VAT_OPTIONS,
} from "@/utils/vat"
import { CreateCustomerDialog } from "./O2cDialogs"
import { type Customer, useO2cSave } from "./queries"

const units = ["Sak", "Kg", "Box", "Ekor", "Pcs", "Trip"] as const

const formSchema = z.object({
  customer_id: z.string().min(1, "Pilih pelanggan eksternal."),
  date: z.iso.date("Pilih tanggal pesanan."),
  items: z
    .array(
      z.object({
        item_id: z.string().min(1, "Pilih item."),
        qty: z
          .string()
          .regex(/^\d{1,10}(\.\d{1,2})?$/, "Masukkan jumlah yang valid.")
          .refine(
            (value) => Number(value) > 0,
            "Jumlah harus lebih besar dari nol."
          ),
        uom: z.enum(units),
        unit_price: z
          .string()
          .regex(
            /^\d{1,13}(\.\d{1,2})?$/,
            "Masukkan nominal dengan maksimal dua angka desimal."
          )
          .refine(
            (value) => Number(value) > 0,
            "Harga satuan harus lebih besar dari nol."
          ),
        tax_code: z.enum(VAT_CODES),
        tax_reason: z.string().max(255, "Alasan override maksimal 255 karakter."),
      })
    )
    .min(1, "Tambahkan minimal satu item."),
})

type Fields = z.infer<typeof formSchema>

const defaultLine: Fields["items"][number] = {
  item_id: "",
  qty: "1",
  uom: "Kg",
  unit_price: "",
  tax_code: "STANDARD",
  tax_reason: "",
}

function parseScaled(value: string | null | undefined) {
  if (typeof value !== "string" || !/^\d{1,13}(\.\d{1,2})?$/.test(value))
    return 0n
  const [whole, fraction = ""] = value.split(".")
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))
}

function lineSubtotalCents(qty: string, unitPrice: string) {
  const scaled = parseScaled(qty) * parseScaled(unitPrice)
  return (scaled + 50n) / 100n
}

export function SalesOrderForm({
  unit,
  master,
  customers,
  onSaved,
}: {
  unit: number
  master: MasterData
  customers: Customer[]
  onSaved: (id: number) => void
}) {
  const save = useO2cSave(unit)
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false)

  const itemById = new Map(master.items.map((item) => [item.id, item]))
  const externalCustomers = customers.filter(
    (c) =>
      !c.is_internal &&
      c.linked_business_unit_id === null &&
      c.is_active !== false &&
      c.is_active !== 0
  )
  const itemOptions = master.items.map((item) => ({
    value: String(item.id),
    label: `${item.sku} - ${item.name}`,
  }))

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<Fields>({
    resolver: zodResolver(
      formSchema.superRefine((values, context) => {
        values.items.forEach((line, index) => {
          const masterItem = itemById.get(Number(line.item_id))
          if (!masterItem) return
          const expectedDefault = defaultItemTaxCode(masterItem)
          if (line.tax_code !== expectedDefault && !line.tax_reason.trim()) {
            context.addIssue({
              code: "custom",
              path: ["items", index, "tax_reason"],
              message:
                "Alasan perubahan pajak wajib diisi saat mengubah klasifikasi default item.",
            })
          }
        })
      })
    ),
    defaultValues: {
      customer_id: "",
      date: today(),
      items: [defaultLine],
    },
  })

  const { fields, append, remove } = useFieldArray({
    name: "items",
    control,
  })
  const watchedItems = useWatch({ control, name: "items" })

  const totals = watchedItems.reduce(
    (acc, line) => {
      const sub = lineSubtotalCents(line.qty ?? "", line.unit_price ?? "")
      const calc = computeVatCents(sub, line.tax_code ?? "STANDARD")
      return {
        subtotal: acc.subtotal + calc.subtotalCents,
        dpp: acc.dpp + calc.dppCents,
        tax: acc.tax + calc.taxCents,
        total: acc.total + calc.grossCents,
      }
    },
    { subtotal: 0n, dpp: 0n, tax: 0n, total: 0n }
  )

  const hasExemptLine = watchedItems.some((line) => {
    const item = itemById.get(Number(line.item_id))
    return needsSkuVerificationNote(line.tax_code, item?.category)
  })

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Buat Sales Order</CardTitle>
          <CardDescription>
            Pesanan pelanggan eksternal untuk PT aktif dengan perhitungan DPP
            dan PPN keluaran per baris item. Untuk penjualan antar-PT, konversi
            PO yang disetujui di Inbox Intercompany.
          </CardDescription>
        </CardHeader>
        <form
          onSubmit={handleSubmit((values) => {
            save.mutate(
              {
                path: "/sales-orders",
                body: {
                  customer_id: Number(values.customer_id),
                  date: values.date,
                  items: values.items.map(
                    ({
                      item_id,
                      qty,
                      uom,
                      unit_price,
                      tax_code,
                      tax_reason,
                    }) => ({
                      item_id: Number(item_id),
                      qty,
                      uom,
                      unit_price,
                      tax_code,
                      ...(tax_reason.trim()
                        ? { tax_reason: tax_reason.trim() }
                        : {}),
                    })
                  ),
                },
              },
              {
                onSuccess: (result) => onSaved(result.data.id),
              }
            )
          })}
        >
          <CardContent className="flex flex-col gap-6">
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.customer_id}>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel className="inline-flex items-center gap-1.5">
                    Pelanggan (Eksternal)
                    <InfoTooltip
                      label="Tentang pemilihan pelanggan"
                      text="Sales Order manual hanya menerima pelanggan eksternal. Sales Order intercompany dibuat dengan mengonversi PO intercompany yang sudah disetujui."
                    />
                  </FieldLabel>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() => setCustomerDialogOpen(true)}
                  >
                    + Pelanggan Baru
                  </Button>
                </div>
                <FormSelect
                  control={control}
                  name="customer_id"
                  label="Pelanggan"
                  placeholder={
                    externalCustomers.length
                      ? "Pilih pelanggan eksternal"
                      : "Belum ada pelanggan eksternal"
                  }
                  options={externalCustomers.map((customer) => ({
                    value: String(customer.id),
                    label: customer.name,
                  }))}
                />
                {externalCustomers.length === 0 && (
                  <FieldDescription>
                    Tambahkan pelanggan eksternal terlebih dahulu lewat tombol
                    &ldquo;+ Pelanggan Baru&rdquo; di atas.
                  </FieldDescription>
                )}
                {errors.customer_id && (
                  <FieldError errors={[errors.customer_id]} />
                )}
              </Field>

              <Field data-invalid={!!errors.date}>
                <FieldLabel>Tanggal pesanan</FieldLabel>
                <FormDatePicker
                  control={control}
                  name="date"
                  label="Tanggal pesanan"
                  placeholder="Pilih tanggal pesanan"
                />
                {errors.date && <FieldError errors={[errors.date]} />}
              </Field>
            </FieldGroup>

            <Separator />

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    Daftar item &amp; pajak (PPN)
                    <InfoTooltip
                      label="Aturan PPN Indonesia"
                      text="PPN Umum: 12% × DPP Nilai Lain (11/12) = 11% efektif. PPN Mewah: 12% × DPP penuh. PPN Dibebaskan (0%): default pakan, DOC, dan unggas hidup. Bukan Objek PPN: DPP & PPN Rp 0."
                    />
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {fields.length} item dalam pesanan ini
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={fields.length >= 200}
                  onClick={() => append(defaultLine)}
                >
                  <Plus aria-hidden data-icon="inline-start" /> Tambah Item
                </Button>
              </div>

              <div className="flex flex-col gap-3">
                {fields.map((field, index) => {
                  const lineError =
                    errors.items?.[index]?.item_id?.message ??
                    errors.items?.[index]?.qty?.message ??
                    errors.items?.[index]?.unit_price?.message ??
                    errors.items?.[index]?.tax_reason?.message
                  const currentLine = watchedItems[index]
                  const selectedItem = itemById.get(
                    Number(currentLine?.item_id)
                  )
                  const defaultCode = selectedItem
                    ? defaultItemTaxCode(selectedItem)
                    : null
                  const isOverride = Boolean(
                    defaultCode &&
                      currentLine?.tax_code &&
                      currentLine.tax_code !== defaultCode
                  )
                  const currentSubtotal = lineSubtotalCents(
                    currentLine?.qty ?? "",
                    currentLine?.unit_price ?? ""
                  )
                  const lineVat = computeVatCents(
                    currentSubtotal,
                    currentLine?.tax_code ?? "STANDARD"
                  )

                  return (
                    <div
                      key={field.id}
                      className="flex flex-col gap-3.5 rounded-xl border border-border/80 bg-muted/20 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-muted-foreground">
                            Item #{index + 1}
                          </span>
                          <VatBadge code={currentLine?.tax_code} compact />
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums">
                            <span className="text-muted-foreground">
                              DPP{" "}
                              <span className="font-medium text-foreground">
                                {rupiah(centsToDecimalString(lineVat.dppCents))}
                              </span>
                            </span>
                            <span className="text-muted-foreground">
                              PPN{" "}
                              <span className="font-medium text-foreground">
                                {rupiah(centsToDecimalString(lineVat.taxCents))}
                              </span>
                            </span>
                            <span className="font-semibold text-foreground">
                              {rupiah(centsToDecimalString(lineVat.grossCents))}
                            </span>
                          </div>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Hapus item ${index + 1}`}
                            disabled={fields.length === 1}
                            onClick={() => remove(index)}
                          >
                            <Trash2 aria-hidden className="text-destructive" />
                          </Button>
                        </div>
                      </div>
                      <FieldGroup className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(11rem,2.4fr)_minmax(4.5rem,0.8fr)_minmax(5rem,0.9fr)_minmax(7.5rem,1.2fr)_minmax(11rem,1.7fr)]">
                        <Field data-invalid={!!errors.items?.[index]?.item_id}>
                          <FieldLabel>Item</FieldLabel>
                          <FormSelect
                            control={control}
                            name={`items.${index}.item_id`}
                            label="Item"
                            placeholder="Pilih item"
                            options={itemOptions}
                            afterChange={(value) => {
                              const picked = master.items.find(
                                (item) => item.id === Number(value)
                              )
                              const known = units.find(
                                (entry) => entry === picked?.default_uom
                              )
                              if (known) setValue(`items.${index}.uom`, known)
                              if (picked) {
                                setValue(
                                  `items.${index}.tax_code`,
                                  defaultItemTaxCode(picked)
                                )
                                setValue(`items.${index}.tax_reason`, "")
                              }
                            }}
                          />
                        </Field>
                        <Field data-invalid={!!errors.items?.[index]?.qty}>
                          <FieldLabel>Jumlah</FieldLabel>
                          <Input
                            required
                            inputMode="decimal"
                            aria-invalid={!!errors.items?.[index]?.qty}
                            {...register(`items.${index}.qty`)}
                          />
                        </Field>
                        <Field>
                          <FieldLabel>Satuan</FieldLabel>
                          <FormSelect
                            control={control}
                            name={`items.${index}.uom`}
                            label="Satuan"
                            options={units.map((u) => ({
                              value: u,
                              label: unitLabel(u),
                            }))}
                          />
                        </Field>
                        <Field
                          data-invalid={!!errors.items?.[index]?.unit_price}
                        >
                          <FieldLabel>Harga satuan (Rp)</FieldLabel>
                          <FormCurrencyInput
                            control={control}
                            name={`items.${index}.unit_price`}
                            required
                            placeholder="0"
                            ariaLabel="Harga satuan dalam Rupiah"
                          />
                        </Field>
                        <Field>
                          <FieldLabel>Kode pajak (PPN)</FieldLabel>
                          <FormSelect
                            control={control}
                            name={`items.${index}.tax_code`}
                            label="Kode pajak"
                            options={VAT_OPTIONS}
                          />
                        </Field>
                      </FieldGroup>

                      {isOverride && (
                        <Field
                          data-invalid={!!errors.items?.[index]?.tax_reason}
                          className="rounded-lg border border-warning-border bg-warning-surface/50 p-3"
                        >
                          <FieldLabel>
                            Alasan perubahan pajak (override)
                          </FieldLabel>
                          <Input
                            required
                            maxLength={255}
                            placeholder={`Default item adalah ${defaultCode ? VAT_CODE_META[defaultCode].shortLabel : "-"}. Jelaskan alasan perubahan klasifikasi…`}
                            aria-invalid={!!errors.items?.[index]?.tax_reason}
                            {...register(`items.${index}.tax_reason`)}
                          />
                          <FieldDescription>
                            Wajib dicatat untuk jejak audit pajak saat kode PPN
                            baris berbeda dari klasifikasi default SKU.
                          </FieldDescription>
                        </Field>
                      )}

                      {lineError && (
                        <p role="alert" className="text-xs text-destructive">
                          {lineError}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>

              {hasExemptLine && (
                <p className="rounded-lg border border-border bg-muted/35 px-3.5 py-2.5 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    Catatan verifikasi SKU:
                  </span>{" "}
                  {POULTRY_EXEMPT_SKU_NOTE}
                </p>
              )}
            </div>

            <ErrorMessage error={save.error} />
          </CardContent>
          <CardFooter className="flex-wrap items-center justify-between gap-4">
            <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
              <div>
                <dt className="text-xs text-muted-foreground">Subtotal</dt>
                <dd className="font-medium">
                  {rupiah(centsToDecimalString(totals.subtotal))}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Total DPP</dt>
                <dd className="font-medium">
                  {rupiah(centsToDecimalString(totals.dpp))}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">PPN Keluaran</dt>
                <dd className="font-medium">
                  {rupiah(centsToDecimalString(totals.tax))}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Estimasi total
                </dt>
                <dd className="text-lg font-semibold tracking-[-0.02em] text-primary">
                  {rupiah(centsToDecimalString(totals.total))}
                </dd>
              </div>
            </dl>
            <Button
              type="submit"
              disabled={
                save.isPending ||
                !master.items.length ||
                !externalCustomers.length
              }
            >
              {save.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Save aria-hidden data-icon="inline-start" />
              )}
              {save.isPending ? "Menyimpan…" : "Buat Sales Order"}
            </Button>
          </CardFooter>
        </form>
      </Card>

      <CreateCustomerDialog
        unit={unit}
        open={customerDialogOpen}
        onOpenChange={setCustomerDialogOpen}
        onCreated={(customerId) =>
          setValue("customer_id", String(customerId), { shouldValidate: true })
        }
      />
    </>
  )
}
