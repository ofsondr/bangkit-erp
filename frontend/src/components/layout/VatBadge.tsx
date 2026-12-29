import { Badge } from "@/components/ui/badge"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { isVatCode, VAT_CODE_META } from "@/utils/vat"

export function VatBadge({
  code,
  compact = false,
}: {
  code: string | null | undefined
  compact?: boolean
}) {
  if (!isVatCode(code)) {
    return <Badge variant="outline">Belum diklasifikasi</Badge>
  }
  const meta = VAT_CODE_META[code]
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Badge variant={meta.badgeVariant} className="cursor-help">
            {compact ? meta.shortLabel : meta.label}
          </Badge>
        }
      />
      <TooltipContent className="max-w-xs flex-col items-start gap-1">
        <p className="font-medium">{meta.label}</p>
        <p className="text-xs opacity-90">{meta.description}</p>
      </TooltipContent>
    </Tooltip>
  )
}
