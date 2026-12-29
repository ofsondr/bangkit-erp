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
          ? "bg-white/14 text-primary-foreground ring-1 ring-white/18"
          : "bg-primary text-primary-foreground",
        className
      )}
    >
      <Layers className="size-[18px]" strokeWidth={1.9} />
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
        "flex min-w-0 items-center",
        compact ? "gap-2.5" : "gap-3",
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
              compact ? "text-[0.9375rem]" : "text-base",
              inverse ? "text-primary-foreground" : "text-foreground"
            )}
          >
            Bangkit
            <span
              className={cn(
                "ml-1 font-normal",
                inverse
                  ? "text-primary-foreground/75"
                  : "text-muted-foreground"
              )}
            >
              ERP
            </span>
          </span>
          {!compact && (
            <span
              className={cn(
                "mt-0.5 truncate text-[11px] font-medium tracking-wide uppercase",
                inverse
                  ? "text-primary-foreground/65"
                  : "text-muted-foreground"
              )}
            >
              Enterprise Multi-Unit
            </span>
          )}
        </div>
      )}
    </div>
  )
}
