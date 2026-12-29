import { useEffect, useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { ArrowSwapHorizontal, Refresh } from "reicon-react"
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
import { Spinner } from "@/components/ui/spinner"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { ErrorMessage } from "@/components/layout/feedback"
import { FormSelect, OptionSelect } from "@/components/layout/OptionSelect"
import type { BusinessUnit, Role } from "@/lib/session"
import { unitLabel } from "@/utils/format"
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
    reference: z.string().uuid("Reference must be a valid UUID."),
    item_id: z.string().min(1, "Select an item to transfer."),
    uom: z
      .string()
      .trim()
      .min(1, "Enter or select a unit of measure.")
      .max(20, "Maximum 20 characters."),
    from_site: z
      .string()
      .trim()
      .regex(
        LOCATION_REGEX,
        "Use 1–32 uppercase letters, numbers, underscores, or hyphens."
      ),
    from_warehouse: z
      .string()
      .trim()
      .regex(
        LOCATION_REGEX,
        "Use 1–32 uppercase letters, numbers, underscores, or hyphens."
      ),
    destination_unit_id: z.string().min(1, "Select destination PT."),
    to_site: z
      .string()
      .trim()
      .regex(
        LOCATION_REGEX,
        "Use 1–32 uppercase letters, numbers, underscores, or hyphens."
      ),
    to_warehouse: z
      .string()
      .trim()
      .regex(
        LOCATION_REGEX,
        "Use 1–32 uppercase letters, numbers, underscores, or hyphens."
      ),
    qty: z
      .string()
      .trim()
      .regex(QTY_REGEX, "Enter a positive quantity (up to 2 decimal places).")
      .refine(
        (value) => Number(value) >= 0.01,
        "Quantity must be at least 0.01."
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
            ? `${u.code} - ${u.name} (Active PT)`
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
        message: "Destination must differ from source site/warehouse or PT.",
      })
      return
    }

    if (availableQty !== null && Number(values.qty) > availableQty) {
      setError("qty", {
        type: "manual",
        message: `Exceeds available balance (${formatQty(availableQty)} ${unitLabel(values.uom)}).`,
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
            <DialogTitle>Transfer stock</DialogTitle>
            <Badge variant={isCrossUnit ? "intercompany" : "secondary"}>
              {isCrossUnit ? "Cross-PT transfer" : "Same-PT transfer"}
            </Badge>
          </div>
          <DialogDescription>
            Move physical inventory directly between warehouses or business
            units. Direct transfers do not create sales orders or intercompany
            eliminations.
          </DialogDescription>
        </DialogHeader>

        <form className="flex flex-col gap-5" onSubmit={handleSubmit(onSubmit)}>
          <FieldGroup>
            {positiveBalances.length > 0 && (
              <Field>
                <FieldLabel>Pick from available stock (optional)</FieldLabel>
                <OptionSelect
                  label="Pick from available stock"
                  value={selectedBalanceKey}
                  placeholder="Select a positive balance to auto-fill source & item…"
                  options={positiveBalances.map((b) => ({
                    value: balanceOptionKey(b),
                    label: `${itemName(b.item_id)} · ${b.site}/${b.warehouse} (${formatQty(b.balance)} ${unitLabel(b.uom)})`,
                  }))}
                  onChange={applyBalancePreset}
                />
                <FieldDescription>
                  Auto-fills item, UoM, and source location from current stock.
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
                  placeholder="Select item"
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
                <FieldLabel>UoM</FieldLabel>
                <FormSelect
                  control={control}
                  name="uom"
                  label="Unit of measure"
                  placeholder="Select UoM"
                  options={uomOptions}
                />
                {errors.uom && <FieldError errors={[errors.uom]} />}
              </Field>
            </div>

            <Separator />

            <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/25 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Source location
                </span>
                <Badge variant="secondary">
                  {unitInfo ? `${unitInfo.code} - ${unitInfo.name}` : `PT #${unit}`}
                </Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field data-invalid={!!errors.from_site}>
                  <FieldLabel htmlFor="transfer-from-site">From site</FieldLabel>
                  <Input
                    id="transfer-from-site"
                    maxLength={32}
                    placeholder="e.g. MAIN"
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
                    From warehouse
                  </FieldLabel>
                  <Input
                    id="transfer-from-wh"
                    maxLength={32}
                    placeholder="e.g. MAIN"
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
                    Available at {watchedFromSite || "—"} /{" "}
                    {watchedFromWarehouse || "—"}:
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
                      Not listed on current balance page (verified on submit)
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/25 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Destination location
                </span>
                {!allowCrossUnit && (
                  <span className="text-xs text-muted-foreground">
                    Restricted to active PT
                  </span>
                )}
              </div>

              <Field data-invalid={!!errors.destination_unit_id}>
                <FieldLabel>Destination PT</FieldLabel>
                {allowCrossUnit ? (
                  <FormSelect
                    control={control}
                    name="destination_unit_id"
                    label="Destination PT"
                    placeholder="Select destination business unit"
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
                    ? "Select the active PT for an internal warehouse move, or another PT for a cross-entity transfer."
                    : "Admin Unit accounts can transfer within the active PT. Cross-PT transfers require Owner or Admin access."}
                </FieldDescription>
                {errors.destination_unit_id && (
                  <FieldError errors={[errors.destination_unit_id]} />
                )}
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field data-invalid={!!errors.to_site}>
                  <FieldLabel htmlFor="transfer-to-site">To site</FieldLabel>
                  <Input
                    id="transfer-to-site"
                    maxLength={32}
                    placeholder="e.g. FARM02"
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
                          className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                        >
                          {site}
                        </button>
                      ))}
                    </div>
                  )}
                  {errors.to_site && <FieldError errors={[errors.to_site]} />}
                </Field>

                <Field data-invalid={!!errors.to_warehouse}>
                  <FieldLabel htmlFor="transfer-to-wh">To warehouse</FieldLabel>
                  <Input
                    id="transfer-to-wh"
                    maxLength={32}
                    placeholder="e.g. WH01"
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
                          className="rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                        >
                          {wh}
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
                Location codes use 1–32 uppercase characters (A–Z, 0–9,{" "}
                <code>_</code>, <code>-</code>).
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.qty}>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="transfer-qty">Quantity</FieldLabel>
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
                      Use max ({formatQty(availableQty)})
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
                  Minimum 0.01, up to 2 decimal places.
                </FieldDescription>
                {errors.qty && <FieldError errors={[errors.qty]} />}
              </Field>

              <Field data-invalid={!!errors.reference}>
                <FieldLabel htmlFor="transfer-reference">
                  Idempotency reference (UUID)
                </FieldLabel>
                <div className="flex items-center gap-2">
                  <Input
                    id="transfer-reference"
                    readOnly
                    value={watchedReference}
                    className="bg-muted/40 font-mono text-xs text-muted-foreground"
                    aria-invalid={!!errors.reference}
                  />
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Generate new UUID reference"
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
                    <TooltipContent>Generate new UUID</TooltipContent>
                  </Tooltip>
                </div>
                <FieldDescription>
                  Prevents duplicate transfers if the same request is retried.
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
              Cancel
            </Button>
            <Button type="submit" disabled={transfer.isPending}>
              {transfer.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <ArrowSwapHorizontal aria-hidden data-icon="inline-start" />
              )}
              {transfer.isPending ? "Transferring…" : "Confirm transfer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
