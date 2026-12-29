import { OptionSelect } from "@/components/layout/OptionSelect"
import { VatBadge } from "@/components/layout/VatBadge"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { isVatCode, VAT_CODE_META, VAT_OPTIONS } from "@/utils/vat"
import { TAX_INHERIT_VALUE } from "./types"

export function TaxInfoSummary({
  npwp,
  isPkp,
  defaultTaxCode,
}: {
  npwp?: string | null
  isPkp?: boolean
  defaultTaxCode?: string | null
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={isPkp ? "success" : "outline"}>
          {isPkp ? "PKP" : "Non-PKP"}
        </Badge>
        {isVatCode(defaultTaxCode) ? (
          <VatBadge code={defaultTaxCode} compact />
        ) : (
          <span className="text-xs text-muted-foreground">PPN ikuti item</span>
        )}
      </div>
      <span className="font-mono text-xs text-muted-foreground">
        {npwp ? `NPWP ${npwp}` : "Belum ada NPWP"}
      </span>
    </div>
  )
}

export function InternalToggleBox({
  id,
  checked,
  disabled,
  label,
  description,
  lockedHint,
  onCheckedChange,
}: {
  id: string
  checked: boolean
  disabled?: boolean
  label: string
  description: string
  lockedHint?: string
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border p-3.5 transition-colors",
        checked
          ? "border-intercompany-border bg-intercompany-surface/55"
          : "border-border bg-muted/25"
      )}
    >
      <Checkbox
        id={id}
        className="mt-0.5"
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(Boolean(value))}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <FieldLabel htmlFor={id} className="cursor-pointer font-medium">
            {label}
          </FieldLabel>
          {checked && <Badge variant="intercompany">Internal</Badge>}
        </div>
        <FieldDescription className="text-xs">{description}</FieldDescription>
        {disabled && lockedHint && (
          <p className="text-xs text-muted-foreground">{lockedHint}</p>
        )}
      </div>
    </div>
  )
}

export function TaxFieldsSection({
  idPrefix,
  npwp,
  isPkp,
  defaultTaxCode,
  pkpDescription,
  onNpwpChange,
  onPkpChange,
  onDefaultTaxCodeChange,
}: {
  idPrefix: string
  npwp: string
  isPkp: boolean
  defaultTaxCode: string
  pkpDescription: string
  onNpwpChange: (value: string) => void
  onPkpChange: (checked: boolean) => void
  onDefaultTaxCodeChange: (value: string) => void
}) {
  const selectedVatMeta = isVatCode(defaultTaxCode)
    ? VAT_CODE_META[defaultTaxCode]
    : null

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border/80 bg-muted/20 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Informasi Pajak &amp; PPN
        </span>
        <div className="flex items-center gap-1.5">
          <Badge variant={isPkp ? "success" : "outline"}>
            {isPkp ? "PKP" : "Non-PKP"}
          </Badge>
          {selectedVatMeta && <VatBadge code={selectedVatMeta.code} compact />}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-npwp`}>NPWP</FieldLabel>
          <Input
            id={`${idPrefix}-npwp`}
            maxLength={30}
            className="font-mono"
            placeholder="00.000.000.0-000.000"
            value={npwp}
            onChange={(e) => onNpwpChange(e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel>Kode pajak PPN default</FieldLabel>
          <OptionSelect
            label="Kode pajak PPN default"
            value={defaultTaxCode}
            options={[
              {
                value: TAX_INHERIT_VALUE,
                label: "Ikuti klasifikasi default item",
              },
              ...VAT_OPTIONS,
            ]}
            onChange={onDefaultTaxCodeChange}
          />
        </Field>
      </div>

      <div className="flex items-start gap-2.5 pt-0.5">
        <Checkbox
          id={`${idPrefix}-pkp`}
          className="mt-0.5"
          checked={isPkp}
          onCheckedChange={(value) => onPkpChange(Boolean(value))}
        />
        <div className="flex flex-col gap-0.5">
          <FieldLabel
            htmlFor={`${idPrefix}-pkp`}
            className="cursor-pointer text-sm font-medium"
          >
            Pengusaha Kena Pajak (PKP)
          </FieldLabel>
          <FieldDescription className="text-xs">
            {pkpDescription}
          </FieldDescription>
        </div>
      </div>

      {selectedVatMeta && (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground">
            {selectedVatMeta.rateLabel}:
          </span>{" "}
          {selectedVatMeta.description}
        </p>
      )}
    </div>
  )
}
