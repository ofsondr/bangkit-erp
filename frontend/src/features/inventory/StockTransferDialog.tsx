import { useEffect, useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { ArrowSwapHorizontal, Refresh } from "@/components/icons"
import { z } from "zod"
import { Badge } from "@/components/ui/badge"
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
import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { ErrorMessage } from "@/components/layout/feedback"
import { FormSelect, OptionSelect } from "@/components/layout/OptionSelect"
import type { BusinessUnit, Role } from "@/lib/session"
import { formatCodeLabel, unitLabel } from "@/utils/format"
import {
  canCrossUnitTransfer,
  formatQty,
  generateUuid,
  parseNumeric,
  type StockBalance,
  useCreateStockTransfer,
} from "./queries"

const LOCATION_REGEX = /^[A-Z0-9_-]{1,32}$/
const QTY_REGEX = /^\d{1,10}(?:\.\d{1,2})?$/
const STANDARD_UOMS = ["Sak", "Kg", "Box", "Ekor", "Pcs", "Trip"] as const

const transferSchema = z
  .object({
    reference: z.string().uuid("Referensi harus berupa UUID yang valid."),
    item_id: z.string().min(1, "Pilih item yang akan ditransfer."),
    uom: z
      .string()
      .trim()
      .min(1, "Pilih atau masukkan satuan.")
      .max(20, "Maksimal 20 karakter."),
    from_site: z
      .string()
      .trim()
      .regex(
        LOCATION_REGEX,
        "Gunakan 1–32 huruf kapital, angka, garis bawah (_), atau tanda hubung (-)."
      ),
    from_warehouse: z
      .string()
      .trim()
      .regex(
        LOCATION_REGEX,
        "Gunakan 1–32 huruf kapital, angka, garis bawah (_), atau tanda hubung (-)."
      ),
    destination_unit_id: z.string().min(1, "Pilih PT tujuan."),
    to_site: z
      .string()
      .trim()
      .regex(
        LOCATION_REGEX,
        "Gunakan 1–32 huruf kapital, angka, garis bawah (_), atau tanda hubung (-)."
      ),
    to_warehouse: z
      .string()
      .trim()
      .regex(
        LOCATION_REGEX,
        "Gunakan 1–32 huruf kapital, angka, garis bawah (_), atau tanda hubung (-)."
      ),
    qty: z
      .string()
      .trim()
      .regex(QTY_REGEX, "Masukkan jumlah positif (maksimal 2 angka desimal).")
      .refine(
        (value) => Number(value) >= 0.01,
        "Jumlah minimal adalah 0,01."
      ),
  })

type TransferFormValues = z.infer<typeof transferSchema>

function balanceOptionKey(b: StockBalance) {
  return `${b.site}::${b.warehouse}::${b.item_id}::${b.uom}`
}

function normalizeLocationInput(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32)
}

export function StockTransferDialog({
  unit,
  unitInfo,
  units,
  role,
  open,
  onOpenChange,
  balances,
  masterItems,
  itemName,
  presetBalance,
}: {
  unit: number
  unitInfo?: BusinessUnit
  units: BusinessUnit[]
  role: Role
  open: boolean
  onOpenChange: (open: boolean) => void
  balances: StockBalance[]
  masterItems: { id: number; sku: string; name: string; default_uom: string }[]
  itemName: (itemId: number) => string
  presetBalance?: StockBalance | null
}) {
  const allowCrossUnit = canCrossUnitTransfer(role)
  const transfer = useCreateStockTransfer(unit)

  const positiveBalances = useMemo(
    () => balances.filter((b) => parseNumeric(b.balance) > 0),
    [balances]
  )

  const knownSites = useMemo(() => {
    const set = new Set<string>(["MAIN"])
    for (const b of balances) {
      if (b.site) set.add(b.site)
    }
    return [...set].sort()
  }, [balances])

  const knownWarehouses = useMemo(() => {
    const set = new Set<string>(["MAIN"])
    for (const b of balances) {
      if (b.warehouse) set.add(b.warehouse)
    }
    return [...set].sort()
  }, [balances])

  const itemOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of masterItems) {
      map.set(String(item.id), `${item.sku} - ${item.name}`)
    }
    for (const b of balances) {
      const key = String(b.item_id)
      if (!map.has(key)) {
        map.set(key, `Item #${b.item_id}`)
      }
    }
    return [...map.entries()].map(([value, label]) => ({ value, label }))
  }, [masterItems, balances])

  const defaultUomByItemId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of masterItems) {
      map.set(String(item.id), item.default_uom)
    }
    return map
  }, [masterItems])

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors },
  } = useForm<TransferFormValues>({
    resolver: zodResolver(transferSchema),
    defaultValues: {
      reference: generateUuid(),
      item_id: presetBalance ? String(presetBalance.item_id) : "",
      uom: presetBalance?.uom ?? "",
      from_site: presetBalance?.site ?? "MAIN",
      from_warehouse: presetBalance?.warehouse ?? "MAIN",
      destination_unit_id: String(unit),
      to_site: "",
      to_warehouse: "MAIN",
      qty: "",
    },
  })

  useEffect(() => {
    if (!open) return
    transfer.reset()
    reset({
      reference: generateUuid(),
      item_id: presetBalance ? String(presetBalance.item_id) : "",
      uom: presetBalance?.uom ?? "",
      from_site: presetBalance?.site ?? "MAIN",
      from_warehouse: presetBalance?.warehouse ?? "MAIN",
      destination_unit_id: String(unit),
      to_site: "",
      to_warehouse: "MAIN",
      qty: "",
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetBalance, unit])

  const watchedItemId = useWatch({ control, name: "item_id" })
  const watchedUom = useWatch({ control, name: "uom" })
  const watchedFromSite = useWatch({ control, name: "from_site" })
  const watchedFromWarehouse = useWatch({ control, name: "from_warehouse" })
  const watchedDestinationUnitId = useWatch({
    control,
    name: "destination_unit_id",
  })
  const watchedReference = useWatch({ control, name: "reference" })

  const uomOptions = useMemo(() => {
    const set = new Set<string>(STANDARD_UOMS)
    if (watchedUom) set.add(watchedUom)
    for (const b of balances) {
      if (b.uom) set.add(b.uom)
    }
    return [...set].map((code) => ({ value: code, label: unitLabel(code) }))
  }, [balances, watchedUom])

  const matchedBalance = useMemo(() => {
    if (!watchedItemId || !watchedUom || !watchedFromSite || !watchedFromWarehouse)
      return null
    return (
      balances.find(
        (b) =>
          String(b.item_id) === watchedItemId &&
          b.uom === watchedUom &&
          b.site === watchedFromSite &&
          b.warehouse === watchedFromWarehouse
      ) ?? null
    )
  }, [
    balances,
    watchedItemId,
    watchedUom,
    watchedFromSite,
    watchedFromWarehouse,
  ])

  const selectedBalanceKey = matchedBalance
    ? balanceOptionKey(matchedBalance)
    : ""

  const availableQty = matchedBalance ? parseNumeric(matchedBalance.balance) : null
  const isCrossUnit = Number(watchedDestinationUnitId) !== unit

  const unitOptions = useMemo(
    () =>
      units.map((u) => ({
        value: String(u.id),
        label:
          u.id === unit
            ? `${u.code} - ${u.name} (PT Aktif)`
            : `${u.code} - ${u.name}`,
      })),
    [units, unit]
  )

  function applyBalancePreset(key: string) {
    const picked = positiveBalances.find((b) => balanceOptionKey(b) === key)
    if (!picked) return
    setValue("item_id", String(picked.item_id), { shouldValidate: true })
    setValue("uom", picked.uom, { shouldValidate: true })
    setValue("from_site", picked.site, { shouldValidate: true })
    setValue("from_warehouse", picked.warehouse, { shouldValidate: true })
  }

  function onSubmit(values: TransferFormValues) {
    const destinationUnitId = allowCrossUnit
      ? Number(values.destination_unit_id)
      : unit

    if (
      destinationUnitId === unit &&
      values.from_site === values.to_site &&
      values.from_warehouse === values.to_warehouse
    ) {
      setError("to_warehouse", {
        type: "manual",
        message: "Tujuan harus berbeda dari site/gudang asal atau PT asal.",
      })
      return
    }

    if (availableQty !== null && Number(values.qty) > availableQty) {
      setError("qty", {
        type: "manual",
        message: `Melebihi saldo tersedia (${formatQty(availableQty)} ${unitLabel(values.uom)}).`,
      })
      return
    }

    transfer.mutate(
      {
        reference: values.reference,
        from_site: values.from_site,
        from_warehouse: values.from_warehouse,
        to_site: values.to_site,
        to_warehouse: values.to_warehouse,
        destination_unit_id: destinationUnitId,
        item_id: Number(values.item_id),
        uom: values.uom,
        qty: values.qty,
      },
      {
        onSuccess: () => {
          onOpenChange(false)
        },
      }
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle>Transfer stok</DialogTitle>
            <Badge variant={isCrossUnit ? "intercompany" : "secondary"}>
              {isCrossUnit ? "Transfer lintas PT" : "Transfer dalam PT"}
            </Badge>
          </div>
          <DialogDescription>
            Pindahkan stok fisik secara langsung antar gudang atau antar unit
            bisnis. Transfer langsung tidak membuat Sales Order maupun eliminasi
            intercompany.
          </DialogDescription>
        </DialogHeader>

        <form className="flex flex-col gap-6" onSubmit={handleSubmit(onSubmit)}>
          <FieldGroup>
            {positiveBalances.length > 0 && (
              <Field>
                <FieldLabel>Pilih dari stok tersedia (opsional)</FieldLabel>
                <OptionSelect
                  label="Pilih dari stok tersedia"
                  value={selectedBalanceKey}
                  placeholder="Pilih saldo positif untuk mengisi asal & item otomatis…"
                  searchable
                    searchPlaceholder="Cari item atau gudang…"
                  options={positiveBalances.map((b) => ({
                    value: balanceOptionKey(b),
                    label: `${itemName(b.item_id)} · ${formatCodeLabel(b.site)} / ${formatCodeLabel(b.warehouse)} (${formatQty(b.balance)} ${unitLabel(b.uom)})`,
                  }))}
                  onChange={applyBalancePreset}
                />
                <FieldDescription>
                  Mengisi item, satuan, dan lokasi asal secara otomatis dari
                  stok saat ini.
                </FieldDescription>
              </Field>
            )}

            <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <Field data-invalid={!!errors.item_id}>
                <FieldLabel>Item</FieldLabel>
                <FormSelect
                  control={control}
                  name="item_id"
                  label="Item"
                  placeholder="Pilih item"
                  searchable
                    searchPlaceholder="Cari item atau SKU…"
                  options={itemOptions}
                  afterChange={(nextItemId) => {
                    const fallbackUom = defaultUomByItemId.get(nextItemId)
                    if (fallbackUom && !watchedUom) {
                      setValue("uom", fallbackUom, { shouldValidate: true })
                    }
                  }}
                />
                {errors.item_id && <FieldError errors={[errors.item_id]} />}
              </Field>

              <Field data-invalid={!!errors.uom}>
                <FieldLabel>Satuan</FieldLabel>
                <FormSelect
                  control={control}
                  name="uom"
                  label="Satuan"
                  placeholder="Pilih satuan"
                  options={uomOptions}
                />
                {errors.uom && <FieldError errors={[errors.uom]} />}
              </Field>
            </div>

            <Separator />

            <div className="surface-inset flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Lokasi asal
                </span>
                <Badge variant="secondary">
                  {unitInfo ? `${unitInfo.code} - ${unitInfo.name}` : `PT #${unit}`}
                </Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field data-invalid={!!errors.from_site}>
                  <FieldLabel htmlFor="transfer-from-site">Site asal</FieldLabel>
                  <Input
                    id="transfer-from-site"
                    maxLength={32}
                    placeholder="cth. MAIN"
                    aria-invalid={!!errors.from_site}
                    {...register("from_site", {
                      onChange: (event) => {
                        setValue(
                          "from_site",
                          normalizeLocationInput(event.target.value),
                          { shouldValidate: true }
                        )
                      },
                    })}
                  />
                  {errors.from_site && (
                    <FieldError errors={[errors.from_site]} />
                  )}
                </Field>

                <Field data-invalid={!!errors.from_warehouse}>
                  <FieldLabel htmlFor="transfer-from-wh">
                    Gudang asal
                  </FieldLabel>
                  <Input
                    id="transfer-from-wh"
                    maxLength={32}
                    placeholder="cth. MAIN"
                    aria-invalid={!!errors.from_warehouse}
                    {...register("from_warehouse", {
                      onChange: (event) => {
                        setValue(
                          "from_warehouse",
                          normalizeLocationInput(event.target.value),
                          { shouldValidate: true }
                        )
                      },
                    })}
                  />
                  {errors.from_warehouse && (
                    <FieldError errors={[errors.from_warehouse]} />
                  )}
                </Field>
              </div>
              {watchedItemId && watchedUom && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">
                    Tersedia di{" "}
                    {watchedFromSite ? formatCodeLabel(watchedFromSite) : "—"}{" "}
                    /{" "}
                    {watchedFromWarehouse
                      ? formatCodeLabel(watchedFromWarehouse)
                      : "—"}
                    :
                  </span>
                  {availableQty !== null ? (
                    <span
                      className={
                        availableQty > 0
                          ? "font-semibold text-success-foreground tabular-nums"
                          : "font-semibold text-destructive-ink tabular-nums"
                      }
                    >
                      {formatQty(availableQty)} {unitLabel(watchedUom)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">
                      Tidak tercantum di halaman saldo ini (diverifikasi saat
                      kirim)
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="surface-inset flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Lokasi tujuan
                </span>
                {!allowCrossUnit && (
                  <span className="text-xs text-muted-foreground">
                    Khusus dalam PT aktif
                  </span>
                )}
              </div>

              <Field data-invalid={!!errors.destination_unit_id}>
                <FieldLabel>PT tujuan</FieldLabel>
                {allowCrossUnit ? (
                  <FormSelect
                    control={control}
                    name="destination_unit_id"
                    label="PT tujuan"
                    placeholder="Pilih PT tujuan"
                    options={unitOptions}
                  />
                ) : (
                  <Input
                    readOnly
                    value={
                      unitInfo
                        ? `${unitInfo.code} - ${unitInfo.name}`
                        : `PT #${unit}`
                    }
                    className="bg-muted/50 text-muted-foreground"
                  />
                )}
                <FieldDescription>
                  {allowCrossUnit
                    ? "Pilih PT aktif untuk pemindahan gudang internal, atau pilih PT lain untuk transfer lintas entitas."
                    : "Akun Admin Unit hanya dapat mentransfer dalam PT aktif. Transfer lintas PT membutuhkan akses Owner atau Admin."}
                </FieldDescription>
                {errors.destination_unit_id && (
                  <FieldError errors={[errors.destination_unit_id]} />
                )}
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field data-invalid={!!errors.to_site}>
                  <FieldLabel htmlFor="transfer-to-site">Site tujuan</FieldLabel>
                  <Input
                    id="transfer-to-site"
                    maxLength={32}
                    placeholder="cth. FARM02"
                    aria-invalid={!!errors.to_site}
                    {...register("to_site", {
                      onChange: (event) => {
                        setValue(
                          "to_site",
                          normalizeLocationInput(event.target.value),
                          { shouldValidate: true }
                        )
                      },
                    })}
                  />
                  {knownSites.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {knownSites.slice(0, 5).map((site) => (
                        <button
                          key={site}
                          type="button"
                          onClick={() =>
                            setValue("to_site", site, { shouldValidate: true })
                          }
                          className="rounded-full bg-card px-2.5 py-1 text-xs leading-4 font-medium text-muted-foreground ring-1 ring-line ring-inset transition-colors hover:bg-tint hover:text-ink-strong hover:ring-primary/45"
                        >
                          {formatCodeLabel(site)}
                        </button>
                      ))}
                    </div>
                  )}
                  {errors.to_site && <FieldError errors={[errors.to_site]} />}
                </Field>

                <Field data-invalid={!!errors.to_warehouse}>
                  <FieldLabel htmlFor="transfer-to-wh">Gudang tujuan</FieldLabel>
                  <Input
                    id="transfer-to-wh"
                    maxLength={32}
                    placeholder="cth. WH01"
                    aria-invalid={!!errors.to_warehouse}
                    {...register("to_warehouse", {
                      onChange: (event) => {
                        setValue(
                          "to_warehouse",
                          normalizeLocationInput(event.target.value),
                          { shouldValidate: true }
                        )
                      },
                    })}
                  />
                  {knownWarehouses.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {knownWarehouses.slice(0, 5).map((wh) => (
                        <button
                          key={wh}
                          type="button"
                          onClick={() =>
                            setValue("to_warehouse", wh, {
                              shouldValidate: true,
                            })
                          }
                          className="rounded-full bg-card px-2.5 py-1 text-xs leading-4 font-medium text-muted-foreground ring-1 ring-line ring-inset transition-colors hover:bg-tint hover:text-ink-strong hover:ring-primary/45"
                        >
                          {formatCodeLabel(wh)}
                        </button>
                      ))}
                    </div>
                  )}
                  {errors.to_warehouse && (
                    <FieldError errors={[errors.to_warehouse]} />
                  )}
                </Field>
              </div>
              <p className="text-xs text-muted-foreground">
                Kode lokasi menggunakan 1–32 karakter kapital (A–Z, 0–9,{" "}
                <code>_</code>, <code>-</code>).
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.qty}>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="transfer-qty">Jumlah</FieldLabel>
                  {availableQty !== null && availableQty > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setValue(
                          "qty",
                          availableQty.toFixed(2).replace(/\.?0+$/, ""),
                          {
                            shouldValidate: true,
                          }
                        )
                      }
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Isi maks. ({formatQty(availableQty)})
                    </button>
                  )}
                </div>
                <Input
                  id="transfer-qty"
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  className="tabular-nums"
                  aria-invalid={!!errors.qty}
                  {...register("qty")}
                />
                <FieldDescription>
                  Minimal 0,01, maksimal 2 angka desimal.
                </FieldDescription>
                {errors.qty && <FieldError errors={[errors.qty]} />}
              </Field>

              <Field data-invalid={!!errors.reference}>
                <FieldLabel htmlFor="transfer-reference">
                  Referensi unik (UUID)
                </FieldLabel>
                <div className="flex items-center gap-2">
                  <Input
                    id="transfer-reference"
                    readOnly
                    value={watchedReference}
                    className="bg-recessed text-xs text-muted-foreground tabular-nums"
                    aria-invalid={!!errors.reference}
                  />
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Buat referensi UUID baru"
                          onClick={() =>
                            setValue("reference", generateUuid(), {
                              shouldValidate: true,
                            })
                          }
                        />
                      }
                    >
                      <Refresh aria-hidden />
                    </TooltipTrigger>
                    <TooltipContent>Buat UUID baru</TooltipContent>
                  </Tooltip>
                </div>
                <FieldDescription>
                  Mencegah duplikasi transfer jika permintaan dikirim ulang.
                </FieldDescription>
                {errors.reference && <FieldError errors={[errors.reference]} />}
              </Field>
            </div>
          </FieldGroup>

          <ErrorMessage error={transfer.error} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={transfer.isPending}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" loading={transfer.isPending}>
              <ArrowSwapHorizontal aria-hidden data-icon="inline-start" />
              Konfirmasi Transfer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
