import { useEffect, useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { ClipboardCheck, Refresh } from "@/components/icons"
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
import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { FormDatePicker } from "@/components/layout/DatePicker"
import { ErrorMessage } from "@/components/layout/feedback"
import { FormSelect, OptionSelect } from "@/components/layout/OptionSelect"
import { hasFullAccess, type BusinessUnit, type Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { formatCodeLabel, today, unitLabel } from "@/utils/format"
import {
  formatQty,
  formatSignedQty,
  generateUuid,
  paginatedItems,
  parseNumeric,
  type StockAdjustmentType,
  type StockBalance,
  useCreateStockAdjustment,
  useInventoryBalances,
} from "./queries"

const LOCATION_REGEX = /^[A-Z0-9_-]{1,32}$/
const QTY_REGEX = /^\d{1,10}(?:\.\d{1,2})?$/
const STANDARD_UOMS = ["Sak", "Kg", "Box", "Ekor", "Pcs", "Trip"] as const

const ADJUSTMENT_TYPE_META: Record<
  StockAdjustmentType,
  {
    label: string
    shortLabel: string
    description: string
    badgeVariant: "info" | "success" | "destructive"
    reasonPresets: string[]
  }
> = {
  OPENING_BALANCE: {
    label: "Saldo Awal (+)",
    shortLabel: "Saldo Awal",
    description: "Inisialisasi stok awal di lokasi gudang (+ masuk).",
    badgeVariant: "info",
    reasonPresets: [
      "Saldo awal stok gudang saat mulai pencatatan ERP",
      "Saldo awal hasil stock opname awal bulan",
    ],
  },
  ADJUSTMENT_IN: {
    label: "Penyesuaian Tambah (+)",
    shortLabel: "Tambah (+)",
    description: "Menambah stok karena selisih lebih opname atau temuan fisik.",
    badgeVariant: "success",
    reasonPresets: [
      "Selisih lebih hasil stock opname fisik",
      "Koreksi pencatatan penerimaan barang",
    ],
  },
  ADJUSTMENT_OUT: {
    label: "Penyesuaian Kurang (-)",
    shortLabel: "Kurang (-)",
    description: "Mengurangi stok karena susut, rusak, atau selisih kurang opname.",
    badgeVariant: "destructive",
    reasonPresets: [
      "Susut atau kerusakan barang di gudang",
      "Selisih kurang hasil stock opname fisik",
      "Barang kadaluarsa / tidak layak pakai",
    ],
  },
}

const adjustmentSchema = z.object({
  target_unit_id: z.string().min(1, "Pilih PT."),
  reference: z.string().uuid("Referensi harus berupa UUID yang valid."),
  type: z.enum(["OPENING_BALANCE", "ADJUSTMENT_IN", "ADJUSTMENT_OUT"]),
  item_id: z.string().min(1, "Pilih item."),
  uom: z
    .string()
    .trim()
    .min(1, "Pilih atau masukkan satuan.")
    .max(20, "Maksimal 20 karakter."),
  site: z
    .string()
    .trim()
    .regex(
      LOCATION_REGEX,
      "Gunakan 1–32 huruf kapital, angka, garis bawah (_), atau tanda hubung (-)."
    ),
  warehouse: z
    .string()
    .trim()
    .regex(
      LOCATION_REGEX,
      "Gunakan 1–32 huruf kapital, angka, garis bawah (_), atau tanda hubung (-)."
    ),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal mutasi yang valid."),
  qty: z
    .string()
    .trim()
    .regex(QTY_REGEX, "Masukkan jumlah positif (maksimal 2 angka desimal).")
    .refine((value) => Number(value) >= 0.01, "Jumlah minimal adalah 0,01."),
  reason: z
    .string()
    .trim()
    .min(3, "Alasan wajib diisi minimal 3 karakter.")
    .max(500, "Alasan maksimal 500 karakter."),
})

type AdjustmentFormValues = z.infer<typeof adjustmentSchema>

function balanceOptionKey(b: StockBalance) {
  return `${b.site}::${b.warehouse}::${b.item_id}::${b.uom}`
}

function normalizeLocationInput(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32)
}

export function StockAdjustmentDialog({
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
  defaultType = "OPENING_BALANCE",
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
  defaultType?: StockAdjustmentType
}) {
  const canPickUnit = hasFullAccess(role)
  const adjustment = useCreateStockAdjustment(unit)

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors },
  } = useForm<AdjustmentFormValues>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: {
      target_unit_id: String(unit),
      reference: generateUuid(),
      type: defaultType,
      item_id: presetBalance ? String(presetBalance.item_id) : "",
      uom: presetBalance?.uom ?? "",
      site: presetBalance?.site ?? "MAIN",
      warehouse: presetBalance?.warehouse ?? "MAIN",
      date: today(),
      qty: "",
      reason: "",
    },
  })

  useEffect(() => {
    if (!open) return
    adjustment.reset()
    reset({
      target_unit_id: String(unit),
      reference: generateUuid(),
      type: defaultType,
      item_id: presetBalance ? String(presetBalance.item_id) : "",
      uom: presetBalance?.uom ?? "",
      site: presetBalance?.site ?? "MAIN",
      warehouse: presetBalance?.warehouse ?? "MAIN",
      date: today(),
      qty: "",
      reason: "",
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetBalance, defaultType, unit])

  const watchedTargetUnitId = useWatch({ control, name: "target_unit_id" })
  const watchedType = useWatch({ control, name: "type" })
  const watchedItemId = useWatch({ control, name: "item_id" })
  const watchedUom = useWatch({ control, name: "uom" })
  const watchedSite = useWatch({ control, name: "site" })
  const watchedWarehouse = useWatch({ control, name: "warehouse" })
  const watchedQty = useWatch({ control, name: "qty" })
  const watchedReference = useWatch({ control, name: "reference" })

  const selectedUnitId = canPickUnit
    ? Number(watchedTargetUnitId) || unit
    : unit

  const selectedUnitBalancesQuery = useInventoryBalances(
    selectedUnitId,
    1,
    open && selectedUnitId !== unit
  )

  const activeBalances = useMemo(() => {
    if (selectedUnitId === unit) return balances
    return paginatedItems(selectedUnitBalancesQuery.data)
  }, [selectedUnitId, unit, balances, selectedUnitBalancesQuery.data])

  const knownSites = useMemo(() => {
    const set = new Set<string>(["MAIN"])
    for (const b of activeBalances) {
      if (b.site) set.add(b.site)
    }
    return [...set].sort()
  }, [activeBalances])

  const knownWarehouses = useMemo(() => {
    const set = new Set<string>(["MAIN"])
    for (const b of activeBalances) {
      if (b.warehouse) set.add(b.warehouse)
    }
    return [...set].sort()
  }, [activeBalances])

  const itemOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of masterItems) {
      map.set(String(item.id), `${item.sku} - ${item.name}`)
    }
    for (const b of activeBalances) {
      const key = String(b.item_id)
      if (!map.has(key)) {
        map.set(key, `Item #${b.item_id}`)
      }
    }
    return [...map.entries()].map(([value, label]) => ({ value, label }))
  }, [masterItems, activeBalances])

  const defaultUomByItemId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of masterItems) {
      map.set(String(item.id), item.default_uom)
    }
    return map
  }, [masterItems])

  const uomOptions = useMemo(() => {
    const set = new Set<string>(STANDARD_UOMS)
    if (watchedUom) set.add(watchedUom)
    for (const b of activeBalances) {
      if (b.uom) set.add(b.uom)
    }
    return [...set].map((code) => ({ value: code, label: unitLabel(code) }))
  }, [activeBalances, watchedUom])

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

  const matchedBalance = useMemo(() => {
    if (!watchedItemId || !watchedUom || !watchedSite || !watchedWarehouse) {
      return null
    }
    return (
      activeBalances.find(
        (b) =>
          String(b.item_id) === watchedItemId &&
          b.uom === watchedUom &&
          b.site === watchedSite &&
          b.warehouse === watchedWarehouse
      ) ?? null
    )
  }, [activeBalances, watchedItemId, watchedUom, watchedSite, watchedWarehouse])

  const selectedBalanceKey = matchedBalance
    ? balanceOptionKey(matchedBalance)
    : ""

  const currentBalance = matchedBalance
    ? parseNumeric(matchedBalance.balance)
    : 0
  const numericQty = QTY_REGEX.test((watchedQty ?? "").trim())
    ? Number((watchedQty ?? "").trim())
    : 0
  const signedDelta =
    watchedType === "ADJUSTMENT_OUT" ? -numericQty : numericQty
  const projectedBalance =
    Math.round((currentBalance + signedDelta) * 100) / 100
  const exceedsAvailable =
    watchedType === "ADJUSTMENT_OUT" &&
    numericQty > 0 &&
    numericQty > currentBalance

  const typeMeta = ADJUSTMENT_TYPE_META[watchedType]

  function applyBalancePreset(key: string) {
    const picked = activeBalances.find((b) => balanceOptionKey(b) === key)
    if (!picked) return
    setValue("item_id", String(picked.item_id), { shouldValidate: true })
    setValue("uom", picked.uom, { shouldValidate: true })
    setValue("site", picked.site, { shouldValidate: true })
    setValue("warehouse", picked.warehouse, { shouldValidate: true })
  }

  function onSubmit(values: AdjustmentFormValues) {
    if (
      values.type === "ADJUSTMENT_OUT" &&
      matchedBalance &&
      Number(values.qty) > currentBalance
    ) {
      setError("qty", {
        type: "manual",
        message: `Melebihi saldo tersedia (${formatQty(currentBalance)} ${unitLabel(values.uom)}).`,
      })
      return
    }

    adjustment.mutate(
      {
        target_unit_id: canPickUnit ? Number(values.target_unit_id) : unit,
        reference: values.reference,
        type: values.type,
        site: values.site,
        warehouse: values.warehouse,
        item_id: Number(values.item_id),
        uom: values.uom,
        qty: values.qty,
        date: values.date,
        reason: values.reason,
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
            <DialogTitle>Catat Saldo Awal / Adjustment Stok</DialogTitle>
            <Badge variant={typeMeta.badgeVariant}>{typeMeta.shortLabel}</Badge>
          </div>
          <DialogDescription>
            Perubahan stok dicatat langsung ke riwayat mutasi stok beserta
            alasan wajib, saldo sebelum/sesudah, dan jejak audit pengguna.
          </DialogDescription>
        </DialogHeader>

        <form className="flex flex-col gap-6" onSubmit={handleSubmit(onSubmit)}>
          <FieldGroup>
            <Field data-invalid={!!errors.type}>
              <FieldLabel>Jenis pencatatan</FieldLabel>
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    "OPENING_BALANCE",
                    "ADJUSTMENT_IN",
                    "ADJUSTMENT_OUT",
                  ] as const
                ).map((entry) => {
                  const active = watchedType === entry
                  const meta = ADJUSTMENT_TYPE_META[entry]
                  return (
                    <button
                      key={entry}
                      type="button"
                      onClick={() =>
                        setValue("type", entry, { shouldValidate: true })
                      }
                      className={cn(
                        "flex flex-col items-start gap-1 rounded-lg px-3 py-2 text-left transition-colors ring-1 ring-inset",
                        active
                          ? "bg-primary/8 text-ink-strong ring-primary"
                          : "bg-card text-foreground ring-line hover:bg-tint"
                      )}
                    >
                      <span className="text-sm leading-5 font-semibold">
                        {meta.label}
                      </span>
                      <span className="text-xs leading-4 text-muted-foreground">
                        {entry === "OPENING_BALANCE"
                          ? "Stok awal gudang"
                          : entry === "ADJUSTMENT_IN"
                            ? "Tambah saldo (+)"
                            : "Kurangi saldo (-)"}
                      </span>
                    </button>
                  )
                })}
              </div>
              <FieldDescription>{typeMeta.description}</FieldDescription>
              {errors.type && <FieldError errors={[errors.type]} />}
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.target_unit_id}>
                <FieldLabel>PT / Unit Bisnis</FieldLabel>
                {canPickUnit ? (
                  <FormSelect
                    control={control}
                    name="target_unit_id"
                    label="PT / Unit Bisnis"
                    placeholder="Pilih PT"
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
                    className="bg-recessed text-muted-foreground"
                  />
                )}
                {errors.target_unit_id && (
                  <FieldError errors={[errors.target_unit_id]} />
                )}
              </Field>

              <Field data-invalid={!!errors.date}>
                <FieldLabel>Tanggal efektif</FieldLabel>
                <FormDatePicker
                  control={control}
                  name="date"
                  label="Tanggal efektif"
                  placeholder="Pilih tanggal"
                />
                {errors.date && <FieldError errors={[errors.date]} />}
              </Field>
            </div>

            {activeBalances.length > 0 && (
              <Field>
                <FieldLabel>Pilih dari stok yang sudah ada (opsional)</FieldLabel>
                <OptionSelect
                  label="Pilih dari stok yang sudah ada"
                  value={selectedBalanceKey}
                  placeholder="Isi item, satuan, site & gudang otomatis dari saldo…"
                  searchable
                  searchPlaceholder="Cari item, site, atau gudang…"
                  options={activeBalances.map((b) => ({
                    value: balanceOptionKey(b),
                    label: `${itemName(b.item_id)} · ${formatCodeLabel(b.site)} / ${formatCodeLabel(b.warehouse)} (${formatQty(b.balance)} ${unitLabel(b.uom)})`,
                  }))}
                  onChange={applyBalancePreset}
                />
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
                <FieldLabel>Satuan (UoM)</FieldLabel>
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

            <div className="surface-inset flex flex-col gap-3 p-4">
              <span className="text-xs leading-4 font-semibold tracking-wide text-muted-foreground uppercase">
                Lokasi penyimpanan
              </span>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field data-invalid={!!errors.site}>
                  <FieldLabel htmlFor="adjustment-site">Site</FieldLabel>
                  <Input
                    id="adjustment-site"
                    maxLength={32}
                    placeholder="cth. MAIN"
                    aria-invalid={!!errors.site}
                    {...register("site", {
                      onChange: (event) => {
                        setValue(
                          "site",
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
                            setValue("site", site, { shouldValidate: true })
                          }
                          className="rounded-full bg-card px-2.5 py-1 text-xs leading-4 font-medium text-muted-foreground ring-1 ring-line ring-inset transition-colors hover:bg-tint hover:text-ink-strong hover:ring-primary/45"
                        >
                          {formatCodeLabel(site)}
                        </button>
                      ))}
                    </div>
                  )}
                  {errors.site && <FieldError errors={[errors.site]} />}
                </Field>

                <Field data-invalid={!!errors.warehouse}>
                  <FieldLabel htmlFor="adjustment-warehouse">Gudang</FieldLabel>
                  <Input
                    id="adjustment-warehouse"
                    maxLength={32}
                    placeholder="cth. MAIN"
                    aria-invalid={!!errors.warehouse}
                    {...register("warehouse", {
                      onChange: (event) => {
                        setValue(
                          "warehouse",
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
                            setValue("warehouse", wh, { shouldValidate: true })
                          }
                          className="rounded-full bg-card px-2.5 py-1 text-xs leading-4 font-medium text-muted-foreground ring-1 ring-line ring-inset transition-colors hover:bg-tint hover:text-ink-strong hover:ring-primary/45"
                        >
                          {formatCodeLabel(wh)}
                        </button>
                      ))}
                    </div>
                  )}
                  {errors.warehouse && (
                    <FieldError errors={[errors.warehouse]} />
                  )}
                </Field>
              </div>
              <p className="text-xs leading-4 text-muted-foreground">
                Kode site dan gudang memakai 1–32 karakter kapital (A–Z, 0–9,{" "}
                <code>_</code>, <code>-</code>).
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.qty}>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="adjustment-qty">
                    {watchedType === "ADJUSTMENT_OUT"
                      ? "Jumlah pengurangan"
                      : "Jumlah penambahan"}
                  </FieldLabel>
                  {watchedType === "ADJUSTMENT_OUT" && currentBalance > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setValue(
                          "qty",
                          currentBalance.toFixed(2).replace(/\.?0+$/, ""),
                          { shouldValidate: true }
                        )
                      }
                      className="text-xs leading-4 font-medium text-primary hover:underline"
                    >
                      Isi maks. ({formatQty(currentBalance)})
                    </button>
                  )}
                </div>
                <Input
                  id="adjustment-qty"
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
                <FieldLabel htmlFor="adjustment-reference">
                  Referensi unik (UUID)
                </FieldLabel>
                <div className="flex items-center gap-2">
                  <Input
                    id="adjustment-reference"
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
                  Mencegah duplikasi mutasi saat dikirim ulang.
                </FieldDescription>
                {errors.reference && <FieldError errors={[errors.reference]} />}
              </Field>
            </div>

            {watchedItemId && watchedUom && watchedSite && watchedWarehouse && (
              <div className="surface-inset grid gap-3 p-4 sm:grid-cols-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs leading-4 text-muted-foreground">
                    Saldo saat ini
                  </span>
                  <span className="text-sm leading-5 font-semibold text-ink-strong tabular-nums">
                    {formatQty(currentBalance)} {unitLabel(watchedUom)}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs leading-4 text-muted-foreground">
                    Perubahan stok
                  </span>
                  <span
                    className={cn(
                      "text-sm leading-5 font-semibold tabular-nums",
                      signedDelta > 0
                        ? "text-success-foreground"
                        : signedDelta < 0
                          ? "text-destructive-ink"
                          : "text-muted-foreground"
                    )}
                  >
                    {numericQty > 0
                      ? `${formatSignedQty(signedDelta)} ${unitLabel(watchedUom)}`
                      : "—"}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs leading-4 text-muted-foreground">
                    Estimasi saldo akhir
                  </span>
                  <span
                    className={cn(
                      "text-sm leading-5 font-semibold tabular-nums",
                      exceedsAvailable
                        ? "text-destructive-ink"
                        : "text-ink-strong"
                    )}
                  >
                    {formatQty(projectedBalance)} {unitLabel(watchedUom)}
                  </span>
                </div>
              </div>
            )}

            <Separator />

            <Field data-invalid={!!errors.reason}>
              <FieldLabel htmlFor="adjustment-reason">
                Alasan penyesuaian (wajib)
              </FieldLabel>
              <Textarea
                id="adjustment-reason"
                rows={3}
                maxLength={500}
                placeholder="Jelaskan alasan pencatatan saldo awal atau penyesuaian stok…"
                aria-invalid={!!errors.reason}
                {...register("reason")}
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {typeMeta.reasonPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setValue("reason", preset, { shouldValidate: true })
                    }
                    className="rounded-full bg-card px-2.5 py-1 text-xs leading-4 font-medium text-muted-foreground ring-1 ring-line ring-inset transition-colors hover:bg-tint hover:text-ink-strong hover:ring-primary/45"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <FieldDescription>
                Wajib diisi minimal 3 karakter untuk jejak audit inventaris.
              </FieldDescription>
              {errors.reason && <FieldError errors={[errors.reason]} />}
            </Field>
          </FieldGroup>

          <ErrorMessage error={adjustment.error} />

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={adjustment.isPending}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              loading={adjustment.isPending}
              disabled={exceedsAvailable}
            >
              <ClipboardCheck aria-hidden data-icon="inline-start" />
              Simpan Pencatatan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
