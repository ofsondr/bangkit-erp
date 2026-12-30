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
    <div className="flex min-w-0 shrink items-center gap-2 text-sm font-medium whitespace-nowrap">
      <span className="hidden shrink-0 items-center gap-1 text-xs leading-4 text-muted-foreground xl:inline-flex">
        PT Aktif
        <InfoTooltip
          label="Tentang konteks PT aktif"
          text="Semua aktivitas Pengadaan (PO, PR, Inbox) dan Order to Cash (Pelanggan, Sales Order, Pengiriman, Invoice AR, Penerimaan Pembayaran, AR Aging) berjalan sesuai PT yang dipilih."
        />
      </span>
      <OptionSelect
        label="PT aktif"
        className="w-44 sm:w-52 lg:w-56 xl:w-72"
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
