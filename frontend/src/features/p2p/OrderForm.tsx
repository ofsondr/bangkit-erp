import { useEffect } from "react"
import { Plus, Save, Send, Trash2 } from "reicon-react"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { MasterData } from "@/features/master-data/queries"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { FormCurrencyInput } from "@/components/layout/CurrencyInput"
import { FormDatePicker } from "@/components/layout/DatePicker"
import { FormSelect } from "@/components/layout/OptionSelect"
import { InfoTooltip } from "@/components/layout/PageGuide"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { zodResolver } from "@hookform/resolvers/zod"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { ErrorMessage } from "@/components/layout/feedback"
import { rupiah, today, unitLabel } from "@/utils/format"
import {
  type Order,
  type PurchaseRequest,
  type PurchaseRequestDetail,
  useSave,
  useUnitData,
} from "./queries"

const units = ["Sak", "Kg", "Box", "Ekor", "Pcs", "Trip"] as const
const price = z
  .string()
  .regex(
    /^\d{1,13}(\.\d{1,2})?$/,
    "Masukkan nominal dengan maksimal dua angka desimal."
  )
const formSchema = z.object({
  vendor_id: z.string(),
  payment_term_id: z.string(),
  purchase_request_id: z.string(),
  order_date: z.iso.date(),
  expected_delivery_date: z.string(),
  legacy_po_ref: z.string().max(60),
  notes: z.string().max(4000),
  tax_amount: price,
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
        unit_price: price,
      })
    )
    .min(1),
})

type Fields = z.infer<typeof formSchema>
const defaultLine: Fields["items"][number] = {
  item_id: "",
  qty: "1",
  uom: "Kg",
  unit_price: "0",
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

function centsToDecimal(cents: bigint) {
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`
}

export function OrderForm({
  unit,
  master,
  requests,
  onSaved,
  request = false,
  duplicateFrom,
  reviseOrder,
}: {
  unit: number
  master: MasterData
  requests: PurchaseRequest[]
  onSaved: (id: number) => void
  request?: boolean
  duplicateFrom?: Order | null
  reviseOrder?: Order | null
}) {
  const save = useSave(unit)
  const seed = reviseOrder ?? duplicateFrom ?? null
  const isRevising = Boolean(reviseOrder)

  const itemOptions = master.items.map((item) => ({
    value: String(item.id),
    label: item.name,
  }))
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<Fields>({
    resolver: zodResolver(
      request
        ? formSchema
        : formSchema.superRefine((values, context) => {
            if (!values.vendor_id)
              context.addIssue({
                code: "custom",
                path: ["vendor_id"],
                message: "Pilih vendor.",
              })
            if (!values.payment_term_id)
              context.addIssue({
                code: "custom",
                path: ["payment_term_id"],
                message: "Pilih termin pembayaran.",
              })
          })
    ),
    defaultValues: {
      vendor_id: seed?.vendor_id ? String(seed.vendor_id) : "",
      payment_term_id: seed?.payment_term_id
        ? String(seed.payment_term_id)
        : "",
      purchase_request_id: "none",
      order_date: isRevising && seed?.order_date ? seed.order_date : today(),
      expected_delivery_date:
        isRevising && seed?.expected_delivery_date
          ? seed.expected_delivery_date
          : "",
      legacy_po_ref: isRevising ? (seed?.legacy_po_ref ?? "") : "",
      notes: seed?.notes ?? "",
      tax_amount: seed?.tax_amount ?? "0",
      items: seed?.items.length
        ? seed.items.map((line) => ({
            item_id: String(line.item_id),
            qty: line.qty,
            uom: units.find((entry) => entry === line.uom) ?? "Kg",
            unit_price: line.unit_price,
          }))
        : [defaultLine],
    },
  })
  const { fields, append, remove, replace } = useFieldArray({
    name: "items",
    control,
  })
  const selectedPrId = useWatch({ control, name: "purchase_request_id" })
  const watchedItems = useWatch({ control, name: "items" })
  const watchedTax = useWatch({ control, name: "tax_amount" })

  const activePrId =
    !request && !isRevising && selectedPrId && selectedPrId !== "none"
      ? Number(selectedPrId)
      : null
  const prDetail = useUnitData<{ data: PurchaseRequestDetail }>(
    unit,
    `/purchase-requests/${activePrId}`,
    1,
    activePrId !== null
  )

  useEffect(() => {
    const detail = prDetail.data?.data
    if (!detail || !detail.items.length) return
    replace(
      detail.items.map((line) => ({
        item_id: String(line.item_id),
        qty: line.qty,
        uom: units.find((entry) => entry === line.uom) ?? "Kg",
        unit_price: "0",
      }))
    )
    if (detail.notes) {
      setValue("notes", detail.notes)
    }
  }, [prDetail.data, replace, setValue])

  const subtotalCents = watchedItems.reduce(
    (sum, line) => sum + lineSubtotalCents(line.qty ?? "", line.unit_price ?? ""),
    0n
  )
  const taxCents = parseScaled(watchedTax ?? "")
  const totalCents = subtotalCents + taxCents

  function submitOrder(values: Fields, resubmit = false) {
    const items = values.items.map(({ item_id, qty, uom, unit_price }) => ({
      item_id: Number(item_id),
      qty,
      uom,
      ...(request ? {} : { unit_price }),
    }))

    if (isRevising && reviseOrder) {
      save.mutate(
        {
          path: `/purchase-orders/${reviseOrder.id}`,
          method: "put",
          body: {
            vendor_id: Number(values.vendor_id),
            payment_term_id: Number(values.payment_term_id),
            order_date: values.order_date,
            expected_delivery_date: values.expected_delivery_date || null,
            legacy_po_ref: values.legacy_po_ref || null,
            tax_amount: values.tax_amount,
            notes: values.notes || null,
            resubmit,
            items,
          },
        },
        { onSuccess: (result) => onSaved(result.data.id) }
      )
      return
    }

    const body = request
      ? { request_date: values.order_date, notes: values.notes, items }
      : {
          ...values,
          vendor_id: Number(values.vendor_id),
          payment_term_id: Number(values.payment_term_id),
          purchase_request_id:
            values.purchase_request_id !== "none" && values.purchase_request_id
              ? Number(values.purchase_request_id)
              : null,
          expected_delivery_date: values.expected_delivery_date || null,
          items,
        }
    save.mutate(
      { path: request ? "/purchase-requests" : "/purchase-orders", body },
      { onSuccess: (result) => onSaved(result.data.id) }
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {request
            ? "Draf Purchase Request"
            : isRevising
              ? `Revisi ${reviseOrder?.po_number}`
              : duplicateFrom
                ? `Duplikat dari ${duplicateFrom.po_number}`
                : "Draf Purchase Order"}
        </CardTitle>
        <CardDescription>
          {request
            ? "Permintaan pembelian internal untuk persetujuan operasional."
            : isRevising
              ? "Perbarui rincian, lalu simpan sebagai draf atau ajukan ulang."
              : "Nomor dokumen dibuat otomatis sesuai format PT aktif."}
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit((values) => submitOrder(values, false))}>
        <CardContent className="flex flex-col gap-6">
          <FieldGroup className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {!request && (
              <>
                <Field data-invalid={!!errors.vendor_id}>
                  <FieldLabel className="inline-flex items-center gap-1.5">
                    Vendor
                    <InfoTooltip
                      label="Tentang pemilihan vendor"
                      text="Vendor internal PT muncul otomatis saat membuat PO dari PT Bangkit Mitra Unggas (Distribusi)."
                    />
                  </FieldLabel>
                  <FormSelect
                    control={control}
                    name="vendor_id"
                    label="Vendor"
                    placeholder="Pilih vendor"
                    options={master.vendors.map((vendor) => ({
                      value: String(vendor.id),
                      label:
                        vendor.name +
                        (vendor.is_internal ? " (Intercompany)" : ""),
                    }))}
                  />
                  {errors.vendor_id && (
                    <FieldError errors={[errors.vendor_id]} />
                  )}
                </Field>
                <Field data-invalid={!!errors.payment_term_id}>
                  <FieldLabel className="inline-flex items-center gap-1.5">
                    Termin pembayaran
                    <InfoTooltip
                      label="Tentang termin pembayaran"
                      text="Digunakan untuk menghitung tanggal jatuh tempo invoice otomatis (tanggal invoice ditambah hari TOP)."
                    />
                  </FieldLabel>
                  <FormSelect
                    control={control}
                    name="payment_term_id"
                    label="Termin pembayaran"
                    placeholder="Pilih termin pembayaran"
                    options={master.payment_terms.map((term) => ({
                      value: String(term.id),
                      label: term.name,
                    }))}
                  />
                  {errors.payment_term_id && (
                    <FieldError errors={[errors.payment_term_id]} />
                  )}
                </Field>
                {!isRevising && (
                  <Field>
                    <FieldLabel className="inline-flex items-center gap-1.5">
                      Referensi PR
                      <InfoTooltip
                        label="Tentang referensi PR"
                        text="Opsional. Memilih PR yang sudah disetujui akan mengisi daftar item di bawah secara otomatis dan mengubah status PR menjadi Dikonversi ke PO."
                      />
                    </FieldLabel>
                    <FormSelect
                      control={control}
                      name="purchase_request_id"
                      label="Referensi PR"
                      placeholder="Tanpa PR"
                      options={[
                        { value: "none", label: "Tanpa PR" },
                        ...requests
                          .filter((row) => row.status === "APPROVED")
                          .map((row) => ({
                            value: String(row.id),
                            label: row.pr_number,
                          })),
                      ]}
                    />
                  </Field>
                )}
              </>
            )}
            <Field data-invalid={!!errors.order_date}>
              <FieldLabel>Tanggal</FieldLabel>
              <FormDatePicker
                control={control}
                name="order_date"
                label="Tanggal"
                placeholder="Pilih tanggal"
              />
              {errors.order_date && <FieldError errors={[errors.order_date]} />}
            </Field>
            {!request && (
              <>
                <Field>
                  <FieldLabel>Estimasi pengiriman</FieldLabel>
                  <FormDatePicker
                    control={control}
                    name="expected_delivery_date"
                    label="Estimasi pengiriman"
                    placeholder="Tanggal kirim (opsional)"
                    clearable
                  />
                </Field>
                <Field>
                  <FieldLabel className="inline-flex items-center gap-1.5">
                    Nomor PO lama
                    <InfoTooltip
                      label="Tentang referensi PO lama"
                      text="Referensi opsional untuk PO aktif yang dimigrasikan dari sistem Excel/Macro sebelumnya saat cut-off."
                    />
                  </FieldLabel>
                  <Input
                    placeholder="Referensi cut-off (opsional)"
                    {...register("legacy_po_ref")}
                    maxLength={60}
                  />
                </Field>
              </>
            )}
          </FieldGroup>

          <ErrorMessage error={prDetail.error} />
          <Separator />

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <h3 className="text-sm font-semibold">Daftar item</h3>
                <p className="text-xs text-muted-foreground">
                  {fields.length} item dalam draf ini
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={fields.length >= 100}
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
                  errors.items?.[index]?.unit_price?.message
                const currentLine = watchedItems[index]
                const currentSubtotal = lineSubtotalCents(
                  currentLine?.qty ?? "",
                  currentLine?.unit_price ?? ""
                )

                return (
                  <div
                    key={field.id}
                    className="flex flex-col gap-3.5 rounded-xl border border-border/80 bg-muted/20 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-muted-foreground">
                        Item #{index + 1}
                      </span>
                      <div className="flex items-center gap-3">
                        {!request && (
                          <span className="text-xs font-medium text-foreground tabular-nums">
                            {rupiah(centsToDecimal(currentSubtotal))}
                          </span>
                        )}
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
                    <FieldGroup className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,3fr)_minmax(5rem,1fr)_minmax(5rem,1fr)_minmax(8rem,1.4fr)]">
                      <Field data-invalid={!!errors.items?.[index]?.item_id}>
                        <FieldLabel>Item</FieldLabel>
                        <FormSelect
                          control={control}
                          name={`items.${index}.item_id`}
                          label="Item"
                          placeholder="Pilih item"
                          options={itemOptions}
                          afterChange={(value) => {
                            const preferred = master.items.find(
                              (item) => item.id === Number(value)
                            )?.default_uom
                            const known = units.find(
                              (unit) => unit === preferred
                            )
                            if (known) setValue(`items.${index}.uom`, known)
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
                          options={units.map((unit) => ({
                            value: unit,
                            label: unitLabel(unit),
                          }))}
                        />
                      </Field>
                      {!request && (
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
                      )}
                    </FieldGroup>
                    {lineError && (
                      <p role="alert" className="text-xs text-destructive">
                        {lineError}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <Separator />

          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            {!request && (
              <Field data-invalid={!!errors.tax_amount}>
                <FieldLabel>Pajak (Rp)</FieldLabel>
                <FormCurrencyInput
                  control={control}
                  name="tax_amount"
                  required
                  placeholder="0"
                  ariaLabel="Nominal pajak dalam Rupiah"
                />
                {errors.tax_amount && (
                  <FieldError errors={[errors.tax_amount]} />
                )}
              </Field>
            )}
            <Field className={request ? "sm:col-span-2" : undefined}>
              <FieldLabel>Catatan</FieldLabel>
              <Textarea
                placeholder="Jadwal pengiriman, instruksi penanganan, atau catatan pembayaran…"
                {...register("notes")}
                rows={2}
                maxLength={4000}
              />
            </Field>
          </FieldGroup>

          <ErrorMessage error={save.error} />
        </CardContent>
        <CardFooter className="flex-wrap items-center justify-between gap-4">
          {!request ? (
            <dl className="flex flex-wrap gap-x-8 gap-y-1 text-sm tabular-nums">
              <div>
                <dt className="text-xs text-muted-foreground">Subtotal</dt>
                <dd className="font-medium">
                  {rupiah(centsToDecimal(subtotalCents))}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Pajak</dt>
                <dd className="font-medium">
                  {rupiah(centsToDecimal(taxCents))}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Estimasi total
                </dt>
                <dd className="text-lg font-semibold tracking-[-0.02em] text-primary">
                  {rupiah(centsToDecimal(totalCents))}
                </dd>
              </div>
            </dl>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant={isRevising ? "outline" : "default"}
              disabled={save.isPending || !master.items.length}
            >
              {save.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Save aria-hidden data-icon="inline-start" />
              )}
              {save.isPending
                ? "Menyimpan…"
                : isRevising
                  ? "Simpan sebagai Draf"
                  : "Simpan Draf"}
            </Button>
            {isRevising && (
              <Button
                type="button"
                disabled={save.isPending || !master.items.length}
                onClick={handleSubmit((values) => submitOrder(values, true))}
              >
                {save.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Send aria-hidden data-icon="inline-start" />
                )}
                Simpan &amp; Ajukan Ulang
              </Button>
            )}
          </div>
        </CardFooter>
      </form>
    </Card>
  )
}
