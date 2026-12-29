import { Layers } from "@/components/icons"
import { cn } from "@/lib/utils"

export function BrandMark({
  className,
  tone = "default",
}: {
  className?: string
  tone?: "default" | "inverse"
}) {
  const inverse = tone === "inverse"

  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg",
        inverse
          ? "bg-brand-panel-foreground/15 text-brand-panel-foreground ring-1 ring-brand-panel-foreground/20"
          : "bg-primary text-primary-foreground",
        className
      )}
    >
      <Layers className="size-5" strokeWidth={1.9} />
    </span>
  )
}

export function Brand({
  collapseWithSidebar = false,
  compact = false,
  markOnly = false,
  tone = "default",
  className,
}: {
  collapseWithSidebar?: boolean
  compact?: boolean
  markOnly?: boolean
  tone?: "default" | "inverse"
  className?: string
}) {
  const inverse = tone === "inverse"

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-3",
        className
      )}
      aria-label="Bangkit ERP"
    >
      <BrandMark
        tone={tone}
        className={cn(compact ? "size-8" : "size-9")}
      />
      {!markOnly && (
        <div
          className={cn(
            "flex min-w-0 flex-col leading-none",
            collapseWithSidebar && "group-data-[collapsible=icon]:hidden"
          )}
        >
          <span
            className={cn(
              "truncate font-semibold tracking-tight",
              compact ? "text-(length:--text-nav)" : "text-base",
              inverse ? "text-brand-panel-foreground" : "text-foreground"
            )}
          >
            Bangkit
            <span
              className={cn(
                "ml-1 font-normal",
                inverse
                  ? "text-brand-panel-foreground/75"
                  : "text-muted-foreground"
              )}
            >
              ERP
            </span>
          </span>
          {!compact && (
            <span
              className={cn(
                "mt-1 truncate text-xs font-medium tracking-wide uppercase",
                inverse
                  ? "text-brand-panel-foreground/65"
                  : "text-muted-foreground"
              )}
            >
              Sistem Multi-Entitas
            </span>
          )}
        </div>
      )}
    </div>
  )
}
