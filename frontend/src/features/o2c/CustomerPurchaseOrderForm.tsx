import { useRef, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import { FileText, Paperclip, Plus, Save, Trash2, Upload, X } from "@/components/icons"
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
import { cn } from "@/lib/utils"
import { FormCurrencyInput } from "@/components/layout/CurrencyInput"
import { FormDatePicker } from "@/components/layout/DatePicker"
import { ErrorMessage } from "@/components/layout/feedback"
import { FormSelect } from "@/components/layout/OptionSelect"
import { InfoTooltip } from "@/components/layout/PageGuide"
import { VatBadge } from "@/components/layout/VatBadge"
import type { MasterData } from "@/features/master-data/queries"
import { rupiah, today, unitLabel } from "@/utils/format"
import { isSellableItem } from "@/utils/itemClassification"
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
import {
  type Customer,
  type CustomerPurchaseOrderAttachment,
  useCustomerPurchaseOrderAction,
} from "./queries"

const units = ["Sak", "Kg", "Box", "Ekor", "Pcs", "Trip"] as const

const formSchema = z
  .object({
    po_number: z
      .string()
      .trim()
      .min(1, "Masukkan nomor PO dari pelanggan.")
      .max(80, "Nomor PO maksimal 80 karakter."),
    customer_id: z.string().min(1, "Pilih pelanggan eksternal."),
    date: z.iso.date("Pilih tanggal PO pelanggan."),
    requested_delivery_date: z.iso.date("Pilih tanggal kirim yang diminta."),
    attachment_name: z
      .string()
      .max(255, "Nama berkas lampiran maksimal 255 karakter."),
    attachment_mime_type: z
      .string()
      .max(100, "Tipe berkas maksimal 100 karakter."),
    attachment_size_bytes: z.string(),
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
          tax_reason: z
            .string()
            .max(255, "Alasan override maksimal 255 karakter."),
        })
      )
      .min(1, "Tambahkan minimal satu item."),
  })
  .refine(
    (values) => values.requested_delivery_date >= values.date,
    {
      path: ["requested_delivery_date"],
      message: "Tanggal kirim diminta tidak boleh lebih awal dari tanggal PO.",
    }
  )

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

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes) || bytes < 0)
    return "-"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function CustomerPurchaseOrderForm({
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
  const save = useCustomerPurchaseOrderAction(unit)
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const sellableItems = master.items.filter((item) => isSellableItem(item))
  const itemById = new Map(sellableItems.map((item) => [item.id, item]))
  const externalCustomers = customers.filter(
    (c) =>
      !c.is_internal &&
      c.linked_business_unit_id === null &&
      c.is_active !== false &&
      c.is_active !== 0
  )
  const itemOptions = sellableItems.map((item) => ({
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
      po_number: "",
      customer_id: "",
      date: today(),
      requested_delivery_date: today(),
      attachment_name: "",
      attachment_mime_type: "",
      attachment_size_bytes: "",
      items: [defaultLine],
    },
  })

  const { fields, append, remove } = useFieldArray({
    name: "items",
    control,
  })
  const watchedItems = useWatch({ control, name: "items" })
  const attachmentName = useWatch({ control, name: "attachment_name" })
  const attachmentSize = useWatch({ control, name: "attachment_size_bytes" })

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

  function handleFilePicked(file: File | null) {
    if (!file) return
    setValue("attachment_name", file.name.slice(0, 255), {
      shouldValidate: true,
    })
    setValue(
      "attachment_mime_type",
      (file.type || "application/octet-stream").slice(0, 100)
    )
    setValue("attachment_size_bytes", String(file.size))
  }

  function clearAttachment() {
    setValue("attachment_name", "", { shouldValidate: true })
    setValue("attachment_mime_type", "")
    setValue("attachment_size_bytes", "")
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Catat PO Pelanggan</CardTitle>
          <CardDescription>
            Rekam Purchase Order resmi dari pelanggan eksternal sebelum
            divalidasi (harga, stok, tagihan jatuh tempo) dan dinaikkan menjadi
            Sales Order.
          </CardDescription>
        </CardHeader>
        <form
          onSubmit={handleSubmit((values) => {
            const trimmedAttachment = values.attachment_name.trim()
            const parsedSize = values.attachment_size_bytes.trim()
              ? Number(values.attachment_size_bytes.trim())
              : undefined
            const attachment: CustomerPurchaseOrderAttachment | undefined =
              trimmedAttachment
                ? {
                    name: trimmedAttachment,
                    ...(values.attachment_mime_type.trim()
                      ? { mime_type: values.attachment_mime_type.trim() }
                      : {}),
                    ...(parsedSize !== undefined &&
                    Number.isInteger(parsedSize) &&
                    parsedSize >= 0
                      ? { size_bytes: parsedSize }
                      : {}),
                  }
                : undefined

            save.mutate(
              {
                path: "/customer-purchase-orders",
                body: {
                  po_number: values.po_number.trim(),
                  customer_id: Number(values.customer_id),
                  date: values.date,
                  requested_delivery_date: values.requested_delivery_date,
                  ...(attachment ? { attachment } : {}),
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
                successMessage: `PO Pelanggan ${values.po_number.trim().toUpperCase()} tercatat`,
              },
              {
                onSuccess: (result) => onSaved(result.data.id),
              }
            )
          })}
        >
          <CardContent className="flex flex-col gap-6">
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.po_number}>
                <FieldLabel htmlFor="cpo-number">Nomor PO Pelanggan</FieldLabel>
                <Input
                  id="cpo-number"
                  required
                  maxLength={80}
                  placeholder="Contoh: PO-PLG-2026-001"
                  className="tabular-nums uppercase"
                  aria-invalid={!!errors.po_number}
                  {...register("po_number")}
                />
                <FieldDescription>
                  Nomor dokumen PO dari pelanggan (unik untuk setiap pelanggan).
                </FieldDescription>
                {errors.po_number && (
                  <FieldError errors={[errors.po_number]} />
                )}
              </Field>

              <Field data-invalid={!!errors.customer_id}>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel className="inline-flex items-center gap-1.5">
                    Pelanggan (Eksternal)
                    <InfoTooltip
                      label="Tentang pemilihan pelanggan"
                      text="PO Pelanggan hanya menerima pelanggan eksternal yang aktif pada PT terpilih."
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
                  searchable
                  searchPlaceholder="Cari nama atau kode pelanggan…"
                  placeholder={
                    externalCustomers.length
                      ? "Pilih pelanggan eksternal"
                      : "Belum ada pelanggan eksternal"
                  }
                  options={externalCustomers.map((customer) => ({
                    value: String(customer.id),
                    label: customer.name,
                    keywords: customer.code ? [customer.code] : undefined,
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
                <FieldLabel>Tanggal PO</FieldLabel>
                <FormDatePicker
                  control={control}
                  name="date"
                  label="Tanggal PO"
                  placeholder="Pilih tanggal PO"
                />
                {errors.date && <FieldError errors={[errors.date]} />}
              </Field>

              <Field data-invalid={!!errors.requested_delivery_date}>
                <FieldLabel>Tanggal Kirim Diminta</FieldLabel>
                <FormDatePicker
                  control={control}
                  name="requested_delivery_date"
                  label="Tanggal kirim diminta"
                  placeholder="Pilih tanggal kirim diminta"
                />
                <FieldDescription>
                  Jadwal pengiriman yang diminta pelanggan (minimal sama dengan
                  tanggal PO).
                </FieldDescription>
                {errors.requested_delivery_date && (
                  <FieldError errors={[errors.requested_delivery_date]} />
                )}
              </Field>
            </FieldGroup>

            <div className="surface-inset flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Paperclip aria-hidden className="size-4 text-primary" />
                  <span className="text-sm font-semibold text-foreground">
                    Lampiran PO
                  </span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                    Opsional
                  </span>
                </div>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.doc,.docx"
                className="sr-only"
                aria-label="Upload file PDF lampiran PO pelanggan"
                onChange={(event) =>
                  handleFilePicked(event.target.files?.[0] ?? null)
                }
              />

              {attachmentName.trim() ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-3.5 ring-1 ring-primary/25 ring-inset">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <FileText aria-hidden className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <p
                        className="truncate text-sm font-medium text-foreground"
                        title={attachmentName}
                      >
                        {attachmentName}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {attachmentSize
                          ? `File terlampir · ${formatFileSize(Number(attachmentSize))}`
                          : "File terlampir"}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload aria-hidden data-icon="inline-start" />
                      Ganti File
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={clearAttachment}
                    >
                      <X aria-hidden data-icon="inline-start" />
                      Hapus
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(event) => {
                    event.preventDefault()
                    setIsDragging(true)
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault()
                    setIsDragging(false)
                    handleFilePicked(event.dataTransfer.files?.[0] ?? null)
                  }}
                  className={cn(
                    "flex flex-col items-start justify-between gap-4 rounded-xl border border-dashed p-4 transition-colors sm:flex-row sm:items-center sm:p-5",
                    isDragging
                      ? "border-primary bg-primary/10 ring-2 ring-primary/20"
                      : "border-primary/35 bg-secondary/45 hover:border-primary/60 hover:bg-secondary/70"
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/15 ring-inset">
                      <FileText aria-hidden className="size-5" />
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <p className="text-sm font-semibold text-foreground">
                        Unggah berkas PO dari pelanggan
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Pilih atau tarik file PDF ke sini (juga mendukung gambar
                        JPG/PNG).
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="default"
                    size="default"
                    className="w-full shrink-0 sm:w-auto"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload aria-hidden data-icon="inline-start" />
                    Upload File PDF
                  </Button>
                </div>
              )}

              {errors.attachment_name && (
                <FieldError errors={[errors.attachment_name]} />
              )}
            </div>

            <Separator />

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
                    Daftar item, harga &amp; pajak (PPN)
                    <InfoTooltip
                      label="Aturan PPN Indonesia"
                      text="PPN Umum: 12% × DPP Nilai Lain (11/12) = 11% efektif. PPN Mewah: 12% × DPP penuh. PPN Dibebaskan (0%): default pakan, DOC, dan unggas hidup. Bukan Objek PPN: DPP & PPN Rp 0."
                    />
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {fields.length} item dalam PO pelanggan ini · Hanya
                    menampilkan Barang Jualan aktif
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={fields.length >= 200}
                  onClick={() => append(defaultLine)}
                >
                  <Plus aria-hidden data-icon="inline-start" />
                  Tambah Item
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
                      className="surface-inset flex flex-col gap-4 p-4"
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
                            searchable
                            searchPlaceholder="Cari item atau SKU…"
                            options={itemOptions}
                            afterChange={(value) => {
                              const picked = sellableItems.find(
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
                  Estimasi Total PO
                </dt>
                <dd className="font-heading text-lg leading-6 font-semibold tracking-tight text-primary tabular-nums">
                  {rupiah(centsToDecimalString(totals.total))}
                </dd>
              </div>
            </dl>
            <Button
              type="submit"
              loading={save.isPending}
              disabled={!sellableItems.length || !externalCustomers.length}
            >
              <Save aria-hidden data-icon="inline-start" />
              Simpan PO Pelanggan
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
