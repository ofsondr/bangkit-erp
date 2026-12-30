import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"

export type WorkspaceLoadingVariant =
  | "table"
  | "dashboard"
  | "detail"
  | "form"
  | "chart"
  | "guide"
  | "dialog"

export function WorkspaceLoading({
  label,
  variant = "table",
}: {
  label: string
  variant?: WorkspaceLoadingVariant
}) {
  if (variant === "chart") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="grid gap-6 lg:grid-cols-2"
      >
        <span className="sr-only">{label}</span>
        <Skeleton className="h-52 w-full rounded-xl" />
        <Skeleton className="h-52 w-full rounded-xl" />
      </div>
    )
  }

  if (variant === "dialog") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="flex min-h-28 items-center justify-center py-8 text-muted-foreground"
      >
        <Spinner size="default" label={label} />
        <span className="sr-only">{label}</span>
      </div>
    )
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-48 items-center justify-center py-12 text-muted-foreground"
    >
      <Spinner size="lg" label={label} />
      <span className="sr-only">{label}</span>
    </div>
  )
}
