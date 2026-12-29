import { OptionSelect } from "@/components/layout/OptionSelect"
import { InfoTooltip } from "@/components/layout/PageGuide"
import type { BusinessUnit } from "@/lib/session"

export function BusinessUnitSwitcher({
  units,
  active,
  onChange,
}: {
  units: BusinessUnit[]
  active: number | null
  onChange: (unit: number) => void
}) {
  if (!units.length) return null

  return (
    <div className="flex min-w-0 items-center gap-2 text-sm font-medium whitespace-nowrap">
      <span className="hidden items-center gap-1 text-xs text-muted-foreground lg:inline-flex">
        Active PT
        <InfoTooltip
          label="About business unit context"
          text="All Procurement (PO, PR, Inbox) and Order to Cash (Customers, Sales Orders, Deliveries, AR Invoices, Receipts, AR Aging) actions run inside the selected PT context."
        />
      </span>
      <OptionSelect
        label="Active business unit"
        className="w-40 sm:w-56 lg:w-64"
        value={String(active ?? "")}
        options={units.map((unit) => ({
          value: String(unit.id),
          label: `${unit.code} - ${unit.name}`,
        }))}
        onChange={(value) => {
          if (value) onChange(Number(value))
        }}
      />
    </div>
  )
}
