import bangkitLogoRaw from "@/assets/bangkit-erp-placeholder-logo.svg?raw"
import { cn } from "@/lib/utils"

const LOGO_VIEW_BOX =
  bangkitLogoRaw.match(/viewBox="([^"]+)"/)?.[1] ?? "80 88 1950 1950"
const LOGO_PATHS = Array.from(
  bangkitLogoRaw.matchAll(/<path\s+[^>]*d="([^"]+)"/g),
  (match) => match[1]
)

export function BrandMark({
  className,
  tone = "default",
}: {
  className?: string
  tone?: "default" | "inverse"
}) {
  const inverse = tone === "inverse"

  return (
    <svg
      aria-hidden="true"
      viewBox={LOGO_VIEW_BOX}
      fill="currentColor"
      className={cn(
        "size-8 shrink-0 transition-colors duration-150",
        inverse ? "text-brand-panel-foreground" : "text-brand-mark",
        className
      )}
    >
      {LOGO_PATHS.map((d, index) => (
        <path key={index} d={d} />
      ))}
    </svg>
  )
}

export function Brand({
  collapsed = false,
  collapseWithSidebar = false,
  compact = false,
  markOnly = false,
  tone = "default",
  className,
}: {
  collapsed?: boolean
  collapseWithSidebar?: boolean
  compact?: boolean
  markOnly?: boolean
  tone?: "default" | "inverse"
  className?: string
}) {
  const inverse = tone === "inverse"

  return (
    <div
      className={cn("flex min-w-0 items-center gap-3", className)}
      aria-label="Bangkit ERP"
    >
      <BrandMark
        tone={tone}
        className={cn(compact ? "size-8" : "size-9")}
      />
      {!markOnly && (
        <div
          aria-hidden={collapsed || undefined}
          className={cn(
            "flex shrink-0 flex-col whitespace-nowrap transition-opacity duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
            collapsed && "pointer-events-none opacity-0",
            collapseWithSidebar &&
              "group-data-[collapsed=true]/sidebar:pointer-events-none group-data-[collapsed=true]/sidebar:opacity-0"
          )}
        >
          <span
            className={cn(
              "font-semibold tracking-tight whitespace-nowrap",
              compact
                ? "text-(length:--text-nav) leading-5"
                : "text-base leading-6",
              inverse ? "text-brand-panel-foreground" : "text-ink-strong"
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
                "mt-0.5 text-xs leading-4 font-medium tracking-wide whitespace-nowrap uppercase",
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