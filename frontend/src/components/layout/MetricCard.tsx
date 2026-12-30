import type { ReactNode } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

type MetricTone = "default" | "primary" | "success" | "warning" | "destructive"

const toneClasses: Record<MetricTone, string> = {
  default: "text-ink-strong",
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
  loading = false,
  active = false,
  onClick,
  className,
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  tone?: MetricTone
  size?: "default" | "compact"
  loading?: boolean
  active?: boolean
  onClick?: () => void
  className?: string
}) {
  const baseClass = cn(
    "flex min-w-0 flex-col gap-2 rounded-xl border-0 bg-card px-(--card-padding) py-4 text-left ring-1 ring-line shadow-(--shadow-edge) transition-[background-color,box-shadow,color] duration-150",
    onClick &&
      "cursor-pointer hover:bg-tint/45 hover:ring-primary/45 active:bg-recessed/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    active && "bg-secondary/45 ring-primary",
    className
  )

  const content = (
    <>
      <span className="text-xs leading-4 font-medium text-muted-foreground">
        {label}
      </span>
      {loading ? (
        <Skeleton
          className={cn(size === "compact" ? "h-6 w-28" : "h-6 w-20")}
        />
      ) : (
        <span
          className={cn(
            "font-heading font-semibold tracking-tight whitespace-nowrap tabular-nums",
            size === "compact" ? "text-lg leading-7" : "text-2xl leading-8",
            toneClasses[tone]
          )}
        >
          {value}
        </span>
      )}
      {hint &&
        (loading ? (
          <Skeleton className="h-4 w-3/4" />
        ) : (
          <span className="text-xs leading-4 text-muted-foreground">
            {hint}
          </span>
        ))}
    </>
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        aria-busy={loading || undefined}
        className={baseClass}
      >
        {content}
      </button>
    )
  }

  return (
    <div aria-busy={loading || undefined} className={baseClass}>
      {content}
    </div>
  )
}
