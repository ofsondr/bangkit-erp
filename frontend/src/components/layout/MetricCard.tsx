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
    "flex min-w-0 flex-col gap-1.5 rounded-xl border border-border bg-card px-(--card-padding) py-4 text-left transition-colors sm:py-5",
    onClick &&
      "cursor-pointer hover:border-primary/45 active:bg-secondary/55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    active && "border-primary bg-secondary/40",
    className
  )

  const content = (
    <>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span
        className={cn(
          "font-semibold tracking-[-0.025em] break-words tabular-nums",
          size === "compact" ? "text-xl" : "text-2xl sm:text-[1.625rem]",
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
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={baseClass}
      >
        {content}
      </button>
    )
  }

  return <div className={baseClass}>{content}</div>
}
