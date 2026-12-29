import { Badge } from "@/components/ui/badge"
import { statusLabels } from "@/utils/format"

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
  const label = statusLabels[status] ?? status
  if (["PAID", "APPROVED", "RECEIVED"].includes(status))
    return <DueDateBadge bucket={2} label={label} />
  if (
    [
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
        ["REJECTED", "CANCELLED", "RETURNED"].includes(status)
          ? "destructive"
          : "outline"
      }
    >
      {label}
    </Badge>
  )
}
