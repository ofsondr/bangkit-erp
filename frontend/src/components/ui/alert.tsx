import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const alertVariants = cva(
  "relative grid w-full grid-cols-[0_1fr] items-start border-0 ring-1 ring-inset has-[>svg]:grid-cols-[16px_1fr] has-[>svg]:gap-x-3 [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-current",
  {
    variants: {
      variant: {
        default: "bg-card text-card-foreground ring-line",
        info: "bg-info-surface text-info-foreground ring-info-border *:data-[slot=alert-description]:text-info-foreground/90",
        success:
          "bg-success-surface text-success-foreground ring-success-border *:data-[slot=alert-description]:text-success-foreground/90",
        warning:
          "bg-warning-surface text-warning-foreground ring-warning-border *:data-[slot=alert-description]:text-warning-foreground/90",
        destructive:
          "bg-destructive-surface text-destructive-ink ring-destructive-border *:data-[slot=alert-description]:text-destructive-ink/90",
      },
      size: {
        default: "gap-y-1 rounded-lg px-4 py-3 text-sm leading-5",
        sm: "gap-y-0.5 rounded-lg px-3 py-2 text-xs leading-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Alert({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      data-variant={variant ?? "default"}
      data-size={size ?? "default"}
      role="alert"
      className={cn(alertVariants({ variant, size }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "col-start-2 min-h-5 leading-5 font-semibold tracking-tight",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "col-start-2 grid justify-items-start gap-1 text-sm leading-5 text-muted-foreground [&_p]:leading-relaxed",
        className
      )}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription, alertVariants }