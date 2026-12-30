"use client"

import { cn } from "@/lib/utils"
import { cva, type VariantProps } from "class-variance-authority"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import {
  type ButtonHTMLAttributes,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react"
import { spring } from "@/components/smoothui/lib/springs"
import Spinner from "@/components/smoothui/spinner"

/**
 * SmoothButton adapted for Bangkit ERP (Kumo / Astryx / Bangkit Navy).
 * Zero active:scale-* layout-shift, locked whole-pixel line-boxes (leading-5 / leading-4),
 * Bangkit semantic tokens only (no pink --brand or undefined --sui-* variables).
 */
const smoothButtonVariants = cva(
  "relative inline-flex shrink-0 cursor-pointer items-center justify-center border-0 bg-clip-padding font-medium whitespace-nowrap transition-[background-color,color,box-shadow,opacity] duration-150 outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    defaultVariants: {
      shape: "default",
      size: "default",
      variant: "default",
    },
    variants: {
      shape: {
        default: "",
        pill: "rounded-full!",
        square: "rounded-none!",
      },
      size: {
        default: "h-9 gap-2 rounded-lg px-4 text-sm leading-5",
        xs: "h-7 gap-1 rounded-sm px-2 text-xs leading-4 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-sm px-3 text-xs leading-4 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 rounded-lg px-4 text-sm leading-5",
        icon: "size-9 rounded-lg",
        "icon-sm": "size-8 rounded-sm",
        "icon-lg": "size-10 rounded-lg",
      },
      variant: {
        default:
          "bg-primary text-primary-foreground ring-1 ring-primary-ring ring-inset shadow-[inset_0_1px_0_0_rgb(255_255_255/0.14),var(--shadow-edge)] hover:bg-primary-hover active:bg-primary-active",
        solid:
          "bg-primary text-primary-foreground ring-1 ring-primary-ring ring-inset shadow-[inset_0_1px_0_0_rgb(255_255_255/0.14),var(--shadow-edge)] hover:bg-primary-hover active:bg-primary-active",
        outline:
          "bg-control text-foreground ring-1 ring-line-control ring-inset shadow-(--shadow-edge) hover:bg-tint hover:ring-line-control-hover active:bg-recessed",
        secondary:
          "bg-secondary text-secondary-foreground ring-1 ring-primary/12 ring-inset hover:bg-secondary-hover active:bg-secondary-active",
        soft: "bg-secondary text-secondary-foreground hover:bg-secondary-hover active:bg-secondary-active",
        ghost:
          "bg-transparent text-foreground hover:bg-tint hover:text-ink-strong active:bg-recessed",
        destructive:
          "bg-destructive text-destructive-foreground ring-1 ring-destructive-ring ring-inset shadow-[inset_0_1px_0_0_rgb(255_255_255/0.12),var(--shadow-edge)] hover:bg-destructive-hover active:bg-destructive-active focus-visible:outline-destructive",
        link: "bg-transparent text-primary underline-offset-4 hover:underline",
      },
    },
  }
)

export type SmoothButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "prefix"
> &
  VariantProps<typeof smoothButtonVariants> & {
    asChild?: boolean
    loading?: boolean
    prefix?: ReactNode
    suffix?: ReactNode
    ref?: Ref<HTMLButtonElement>
  }

function SmoothButton({
  className,
  variant,
  size,
  shape,
  asChild = false,
  loading = false,
  prefix,
  suffix,
  disabled,
  children,
  ref,
  ...props
}: SmoothButtonProps) {
  const shouldReduceMotion = useReducedMotion()
  const classes = cn(smoothButtonVariants({ className, shape, size, variant }))
  const variantName = variant ?? "default"

  if (asChild) {
    if (!isValidElement(children)) {
      return null
    }
    const child = children as ReactElement<{ className?: string }>
    return cloneElement(child, {
      ...props,
      className: cn(classes, child.props.className),
      "data-variant": variantName,
    } as never)
  }

  return (
    <button
      aria-busy={loading || undefined}
      className={classes}
      data-slot="smooth-button"
      data-variant={variantName}
      disabled={disabled || loading}
      ref={ref}
      type={props.type ?? "button"}
      {...props}
    >
      <span
        className={cn(
          "inline-flex items-center justify-center gap-[inherit] transition-opacity duration-150 ease-out",
          loading && "invisible opacity-0"
        )}
      >
        {prefix}
        {children}
        {suffix}
      </span>
      <AnimatePresence initial={false}>
        {loading ? (
          <motion.span
            animate={{ opacity: 1 }}
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center"
            exit={{ opacity: 0 }}
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
            key="spinner"
            transition={shouldReduceMotion ? { duration: 0 } : spring.fast}
          >
            <Spinner label="Memproses" size="default" />
          </motion.span>
        ) : null}
      </AnimatePresence>
    </button>
  )
}

export default SmoothButton
export { smoothButtonVariants }
