import { cn } from "@/lib/utils"

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("size-7 shrink-0", className)}
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M19.6 7.9C19.6 6.1 20.8 4.8 21.9 5.9C22.6 4.5 24.2 4.8 24.5 6.4C25.4 6.1 26.2 7.0 25.8 8.3C26.5 8.9 27.0 9.6 27.1 10.3L29.8 11.2L27.0 12.2C26.9 13.4 25.9 14.3 25.0 13.9C25.6 17.0 24.4 20.6 21.6 22.4C19.4 23.8 16.0 24.1 12.8 23.1C10.3 22.3 8.5 20.6 7.6 18.6C5.6 19.0 3.8 18.2 3.0 16.7C4.8 16.6 6.3 15.9 7.3 14.8C4.8 14.5 3.1 12.5 3.2 9.8C3.3 8.1 4.4 6.7 6.1 6.2C5.9 7.5 6.5 8.6 7.8 9.2C7.4 7.7 8.3 6.5 9.9 6.6C11.9 6.8 13.4 10.6 15.6 11.4C17.4 12.0 18.7 10.4 19.6 7.9ZM24.2 10.35C24.6418 10.35 25.0 9.99183 25.0 9.55C25.0 9.10817 24.6418 8.75 24.2 8.75C23.7582 8.75 23.4 9.10817 23.4 9.55C23.4 9.99183 23.7582 10.35 24.2 10.35Z"
      />
      <path
        d="M14.8 23.2L13.8 27.5M12.6 27.5H15.5M19.2 22.9L19.6 27.5M18.4 27.5H21.6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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
        className={cn(
          compact ? "size-7" : "size-8",
          inverse ? "text-primary-foreground" : "text-primary"
        )}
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
              compact ? "text-sm" : "text-base",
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
              Operasional Unggas
            </span>
          )}
        </div>
      )}
    </div>
  )
}
