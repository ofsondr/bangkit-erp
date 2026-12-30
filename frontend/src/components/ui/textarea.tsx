import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-20 w-full rounded-lg border-0 bg-control px-3 py-2 text-sm leading-5 text-foreground ring-1 ring-line-control ring-inset shadow-(--shadow-edge) transition-[background-color,box-shadow,color] duration-150 outline-none placeholder:text-ink-placeholder hover:ring-line-control-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--ring)_16%,transparent)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-recessed disabled:text-ink-inactive disabled:ring-hairline disabled:shadow-none aria-invalid:ring-destructive aria-invalid:focus-visible:ring-destructive aria-invalid:focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--destructive)_18%,transparent)]",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }