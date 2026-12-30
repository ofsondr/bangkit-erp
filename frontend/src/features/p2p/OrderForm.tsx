import { useEffect } from "react"
import { Plus, Save, Send, Trash2 } from "@/components/icons"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { MasterData } from "@/features/master-data/queries"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { FormCurrencyInput } from "@/components/layout/CurrencyInput"
import { FormDatePicker } from "@/components/layout/DatePicker"
import { FormSelect } from "@/components/layout/OptionSelect"
import { InfoTooltip } from "@/components/layout/PageGuide"
import { VatBadge } from "@/components/layout/VatBadge"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { zodResolver } from "@hookform/resolvers/zod"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { ErrorMessage } from "@/components/layout/feedback"
import { rupiah, today, unitLabel } from "@/utils/format"
import {
  isPurchasableItem,
  itemTypeShortLabel,
  resolveItemType,
} from "@/utils/itemClassification"
import {
  centsToDecimalString,
  computeVatCents,
  defaultItemTaxCode,
  isVatCode,
  needsSkuVerificationNote,
  POULTRY_EXEMPT_SKU_NOTE,
  VAT_CODE_META,
  VAT_CODES,
  VAT_OPTIONS,
} from "@/utils/vat"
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
        tax_code: z.enum(VAT_CODES),
        tax_reason: z.string().max(255, "Alasan override maksimal 255 karakter."),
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

  const purchasableItems = master.items.filter((item) =>
    isPurchasableItem(item)
  )
  const itemById = new Map(purchasableItems.map((item) => [item.id, item]))
  const itemOptions = purchasableItems.map((item) => ({
    value: String(item.id),
    label: `${item.sku} - ${item.name} (${itemTypeShortLabel(resolveItemType(item))})`,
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
            values.items.forEach((line, index) => {
              const masterItem = itemById.get(Number(line.item_id))
              if (!masterItem) return
              const expectedDefault = defaultItemTaxCode(masterItem)
              if (
                line.tax_code !== expectedDefault &&
                !line.tax_reason.trim()
              ) {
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
      items: seed?.items.length
        ? seed.items.map((line) => {
            const masterItem = itemById.get(line.item_id)
            return {
              item_id: String(line.item_id),
              qty: line.qty,
              uom: units.find((entry) => entry === line.uom) ?? "Kg",
              unit_price: line.unit_price,
              tax_code: isVatCode(line.tax_code)
                ? line.tax_code
                : defaultItemTaxCode(masterItem),
              tax_reason: line.tax_reason ?? "",
            }
          })
        : [defaultLine],
    },
  })
  const { fields, append, remove, replace } = useFieldArray({
    name: "items",
    control,
  })
  const selectedPrId = useWatch({ control, name: "purchase_request_id" })
  const watchedItems = useWatch({ control, name: "items" })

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
      detail.items.map((line) => {
        const masterItem = master.items.find((item) => item.id === line.item_id)
        return {
          item_id: String(line.item_id),
          qty: line.qty,
          uom: units.find((entry) => entry === line.uom) ?? "Kg",
          unit_price: "0",
          tax_code: defaultItemTaxCode(masterItem),
          tax_reason: "",
        }
      })
    )
    if (detail.notes) {
      setValue("notes", detail.notes)
    }
  }, [prDetail.data, master.items, replace, setValue])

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

  const hasExemptLine =
    !request &&
    watchedItems.some((line) => {
      const item = itemById.get(Number(line.item_id))
      return needsSkuVerificationNote(line.tax_code, item?.category)
    })

  function submitOrder(values: Fields, resubmit = false) {
    const items = values.items.map(
      ({ item_id, qty, uom, unit_price, tax_code, tax_reason }) => ({
        item_id: Number(item_id),
        qty,
        uom,
        ...(request
          ? {}
          : {
              unit_price,
              tax_code,
              ...(tax_reason.trim() ? { tax_reason: tax_reason.trim() } : {}),
            }),
      })
    )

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
          vendor_id: Number(values.vendor_id),
          payment_term_id: Number(values.payment_term_id),
          purchase_request_id:
            values.purchase_request_id !== "none" && values.purchase_request_id
              ? Number(values.purchase_request_id)
              : null,
          order_date: values.order_date,
          expected_delivery_date: values.expected_delivery_date || null,
          legacy_po_ref: values.legacy_po_ref || null,
          notes: values.notes || null,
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
              ? "Perbarui rincian item dan kode PPN, lalu simpan sebagai draf atau ajukan ulang."
              : "Nomor dokumen dibuat otomatis sesuai format PT aktif. PPN dihitung otomatis per baris item."}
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
                    searchable
                      searchPlaceholder="Cari vendor…"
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
                <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  Daftar item{!request ? " & pajak (PPN)" : ""}
                  {!request && (
                    <InfoTooltip
                      label="Aturan PPN Indonesia"
                      text="PPN Umum: 12% × DPP Nilai Lain (11/12) = 11% efektif. PPN Mewah: 12% × DPP penuh. PPN Dibebaskan (0%): default pakan, DOC, dan unggas hidup. Bukan Objek PPN: DPP & PPN Rp 0."
                    />
                  )}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {fields.length} item dalam draf ini · Menampilkan Material,
                  Jasa, Perlengkapan, dan Barang pembelian aktif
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
                  errors.items?.[index]?.unit_price?.message ??
                  errors.items?.[index]?.tax_reason?.message
                const currentLine = watchedItems[index]
                const selectedItem = itemById.get(Number(currentLine?.item_id))
                const defaultCode = selectedItem
                  ? defaultItemTaxCode(selectedItem)
                  : null
                const isOverride = Boolean(
                  !request &&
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
                    className="surface-inset flex flex-col gap-4 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-muted-foreground">
                          Item #{index + 1}
                        </span>
                        {!request && (
                          <VatBadge code={currentLine?.tax_code} compact />
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        {!request && (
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
                    <FieldGroup
                      className={
                        request
                          ? "grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,3fr)_minmax(5rem,1fr)_minmax(5rem,1fr)]"
                          : "grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(11rem,2.4fr)_minmax(4.5rem,0.8fr)_minmax(5rem,0.9fr)_minmax(7.5rem,1.2fr)_minmax(11rem,1.7fr)]"
                      }
                    >
                      <Field data-invalid={!!errors.items?.[index]?.item_id}>
                        <FieldLabel>Item</FieldLabel>
                        <FormSelect
                          control={control}
                          name={`items.${index}.item_id`}
                          label="Item"
                          placeholder="Pilih item"
                          searchable
                          searchPlaceholder="Cari item atau SKU…"
                          options={itemOptions}
                          afterChange={(value) => {
                            const picked = purchasableItems.find(
                              (item) => item.id === Number(value)
                            )
                            const known = units.find(
                              (unit) => unit === picked?.default_uom
                            )
                            if (known) setValue(`items.${index}.uom`, known)
                            if (!request && picked) {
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
                          options={units.map((unit) => ({
                            value: unit,
                            label: unitLabel(unit),
                          }))}
                        />
                      </Field>
                      {!request && (
                        <>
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
                        </>
                      )}
                    </FieldGroup>

                    {!request && isOverride && (
                      <Field
                        data-invalid={!!errors.items?.[index]?.tax_reason}
                        className="rounded-lg border-0 bg-warning-surface/70 p-3 ring-1 ring-warning-border ring-inset"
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
              <p className="surface-inset px-4 py-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  Catatan verifikasi SKU:
                </span>{" "}
                {POULTRY_EXEMPT_SKU_NOTE}
              </p>
            )}
          </div>

          <Separator />

          <FieldGroup>
            <Field>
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
                <dt className="text-xs text-muted-foreground">Total PPN</dt>
                <dd className="font-medium">
                  {rupiah(centsToDecimalString(totals.tax))}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Estimasi total
                </dt>
                <dd className="font-heading text-lg leading-6 font-semibold tracking-tight text-primary tabular-nums">
                  {rupiah(centsToDecimalString(totals.total))}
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
              loading={save.isPending}
              disabled={!purchasableItems.length}
            >
              <Save aria-hidden data-icon="inline-start" />
              {isRevising ? "Simpan sebagai Draf" : "Simpan Draf"}
            </Button>
            {isRevising && (
              <Button
                type="button"
                loading={save.isPending}
                disabled={!purchasableItems.length}
                onClick={handleSubmit((values) => submitOrder(values, true))}
              >
                <Send aria-hidden data-icon="inline-start" />
                Simpan &amp; Ajukan Ulang
              </Button>
            )}
          </div>
        </CardFooter>
      </form>
    </Card>
  )
}
