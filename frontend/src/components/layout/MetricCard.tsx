import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

type MetricTone = "default" | "primary" | "success" | "warning" | "destructive"

const toneClasses: Record<MetricTone, string> = {
  default: "text-foreground",
  primary: "text-primary",
  success: "text-success-foreground",
  warning: "text-warning-foreground",
  destructive: "text-destructive-ink",
}

export function MetricCard({
  label,
  value,
  hint,
  tone = "default",
  size = "default",
  active = false,
  onClick,
  className,
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  tone?: MetricTone
  size?: "default" | "compact"
  active?: boolean
  onClick?: () => void
  className?: string
}) {
  const baseClass = cn(
    "flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-card p-4 text-left",
    onClick &&
      "cursor-pointer transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    active && "border-primary bg-secondary/45",
    className
  )

  const content = (
    <>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span
        className={cn(
          "font-semibold tracking-tight break-words tabular-nums",
          size === "compact" ? "text-xl" : "text-2xl",
          toneClasses[tone]
        )}
      >
        {value}
      </span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </>
  )

  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={active} className={baseClass}>
        {content}
      </button>
    )
  }

  return <div className={baseClass}>{content}</div>
}
