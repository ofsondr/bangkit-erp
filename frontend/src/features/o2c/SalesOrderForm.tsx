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
import type { MasterData } from "@/features/master-data/queries"
import { rupiah, today, unitLabel } from "@/utils/format"
import { CreateCustomerDialog } from "./O2cDialogs"
import { centsToDecimal, type Customer, useO2cSave } from "./queries"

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

  const externalCustomers = customers.filter(
    (c) => c.linked_business_unit_id === null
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
    resolver: zodResolver(formSchema),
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

  const totalCents = watchedItems.reduce(
    (sum, line) => sum + lineSubtotalCents(line.qty ?? "", line.unit_price ?? ""),
    0n
  )

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Buat Sales Order</CardTitle>
          <CardDescription>
            Pesanan pelanggan eksternal untuk PT aktif. Untuk penjualan
            antar-PT, konversi PO yang disetujui di Inbox Intercompany.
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
                    ({ item_id, qty, uom, unit_price }) => ({
                      item_id: Number(item_id),
                      qty,
                      uom,
                      unit_price,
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
                  <h3 className="text-sm font-semibold">Daftar item</h3>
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
                          <span className="text-xs font-medium text-foreground tabular-nums">
                            {rupiah(centsToDecimal(currentSubtotal))}
                          </span>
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
                                (entry) => entry === preferred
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

            <ErrorMessage error={save.error} />
          </CardContent>
          <CardFooter className="flex-wrap items-center justify-between gap-4">
            <dl className="flex flex-wrap gap-x-8 gap-y-1 text-sm tabular-nums">
              <div>
                <dt className="text-xs text-muted-foreground">
                  Estimasi total
                </dt>
                <dd className="text-lg font-semibold tracking-[-0.02em] text-primary">
                  {rupiah(centsToDecimal(totalCents))}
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
