"use client"

import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/utils"
import type { ComponentProps } from "react"

export type InputProps = Omit<
  ComponentProps<typeof InputPrimitive>,
  "className"
> & {
  /** Optional CSS class names */
  className?: string
}

/**
 * Bangkit ERP locked input surface:
 * h-9 (36px) with text-sm leading-5 (14px/20px) -> exact 8px vertical breathing room,
 * zero descender clipping, ring-inset hairline control contour (zero layout shift).
 */
const INPUT_CLASS =
  "h-9 w-full min-w-0 rounded-lg border-0 bg-control px-3 py-2 text-sm leading-5 text-foreground ring-1 ring-line-control ring-inset shadow-(--shadow-edge) transition-[background-color,box-shadow,color] duration-150 outline-none file:inline-flex file:h-5 file:border-0 file:bg-transparent file:text-sm file:leading-5 file:font-medium file:text-foreground placeholder:text-ink-placeholder hover:ring-line-control-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--ring)_16%,transparent)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-recessed disabled:text-ink-inactive disabled:ring-hairline disabled:shadow-none aria-invalid:ring-destructive aria-invalid:focus-visible:ring-destructive aria-invalid:focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--destructive)_18%,transparent)]"

/**
 * SmoothUI Input adapted for Bangkit ERP (Kumo / Astryx / Bangkit Navy).
 */
const Input = ({ className, type, ...props }: InputProps) => (
  <InputPrimitive
    className={cn(INPUT_CLASS, className)}
    data-slot="input"
    type={type}
    {...props}
  />
)

export { Input }
export default Input
