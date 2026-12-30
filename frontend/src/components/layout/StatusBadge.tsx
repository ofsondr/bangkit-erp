import { Badge } from "@/components/ui/badge"
import { formatCodeLabel, statusLabels } from "@/utils/format"

export function DueDateBadge({
  bucket,
  label,
}: {
  bucket: number
  label: string
}) {
  if (bucket === 0) return <Badge variant="destructive">{label}</Badge>

  return <Badge variant={bucket === 1 ? "warning" : "success"}>{label}</Badge>
}

export function StatusBadge({ status }: { status: string }) {
  const label = statusLabels[status] ?? formatCodeLabel(status)
  if (["PAID", "APPROVED", "RECEIVED", "TERKONVERSI"].includes(status))
    return <DueDateBadge bucket={2} label={label} />
  if (status === "VALIDASI")
    return <Badge variant="secondary">{label}</Badge>
  if (
    [
      "DITERIMA",
      "SUBMITTED",
      "PENDING_APPROVAL",
      "PARTIAL",
      "PARTIAL_RECEIVED",
      "DELIVERED",
      "PENDING_INVOICE",
      "INVOICED",
    ].includes(status)
  )
    return <DueDateBadge bucket={1} label={label} />

  return (
    <Badge
      variant={
        ["REJECTED", "CANCELLED", "RETURNED", "DITOLAK"].includes(status)
          ? "destructive"
          : "outline"
      }
    >
      {label}
    </Badge>
  )
}
