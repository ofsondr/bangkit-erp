import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const badgeVariants = cva(
  "group/badge inline-flex min-h-6 w-fit shrink-0 items-center justify-center gap-1.5 rounded-full border-0 px-2.5 py-0.5 text-xs leading-4 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&>svg]:pointer-events-none [&>svg]:size-3! [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground ring-1 ring-primary-ring ring-inset [a]:hover:bg-primary-hover",
        secondary:
          "bg-secondary text-secondary-foreground ring-1 ring-primary/12 ring-inset [a]:hover:bg-secondary-hover",
        info: "bg-info-surface text-info-foreground ring-1 ring-info-border ring-inset",
        destructive:
          "bg-destructive-surface text-destructive-ink ring-1 ring-destructive-border ring-inset focus-visible:outline-destructive [a]:hover:bg-destructive/15",
        warning:
          "bg-warning-surface text-warning-foreground ring-1 ring-warning-border ring-inset",
        success:
          "bg-success-surface text-success-foreground ring-1 ring-success-border ring-inset",
        intercompany:
          "bg-intercompany-surface text-intercompany-ink ring-1 ring-intercompany-border ring-inset",
        outline:
          "bg-card text-foreground ring-1 ring-line ring-inset [a]:hover:bg-tint [a]:hover:text-ink-strong",
        ghost:
          "bg-transparent text-muted-foreground hover:bg-tint hover:text-foreground",
        link: "bg-transparent px-0 text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const dotColorMap: Record<
  NonNullable<VariantProps<typeof badgeVariants>["variant"]>,
  string
> = {
  default: "bg-primary",
  secondary: "bg-primary/70",
  info: "bg-info",
  destructive: "bg-destructive",
  warning: "bg-warning",
  success: "bg-success",
  intercompany: "bg-intercompany",
  outline: "bg-muted-foreground",
  ghost: "bg-muted-foreground",
  link: "bg-primary",
}

function Badge({
  className,
  variant = "default",
  appearance = "filled",
  render,
  children,
  ...props
}: useRender.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    appearance?: "filled" | "dot"
  }) {
  const resolvedVariant = variant ?? "default"
  const isDot = appearance === "dot"

  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(
          badgeVariants({ variant: isDot ? "outline" : resolvedVariant }),
          isDot && "bg-card pl-2 text-foreground ring-line",
          className
        ),
        children: isDot ? (
          <>
            <span
              aria-hidden="true"
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                dotColorMap[resolvedVariant]
              )}
            />
            {children}
          </>
        ) : (
          children
        ),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant: resolvedVariant,
      appearance,
    },
  })
}

export { Badge, badgeVariants }