import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center border-0 bg-clip-padding font-medium whitespace-nowrap transition-[background-color,color,box-shadow,opacity] duration-150 outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:ring-2 aria-invalid:ring-destructive/60 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground ring-1 ring-primary-ring ring-inset shadow-[inset_0_1px_0_0_rgb(255_255_255/0.14),var(--shadow-edge)] hover:bg-primary-hover active:bg-primary-active",
        outline:
          "bg-control text-foreground ring-1 ring-line-control ring-inset shadow-(--shadow-edge) hover:bg-tint hover:ring-line-control-hover active:bg-recessed aria-expanded:bg-tint aria-expanded:text-ink-strong",
        secondary:
          "bg-secondary text-secondary-foreground ring-1 ring-primary/12 ring-inset hover:bg-secondary-hover active:bg-secondary-active aria-expanded:bg-secondary-hover aria-expanded:text-secondary-foreground",
        ghost:
          "bg-transparent text-foreground hover:bg-tint hover:text-ink-strong active:bg-recessed aria-expanded:bg-tint aria-expanded:text-ink-strong",
        destructive:
          "bg-destructive text-destructive-foreground ring-1 ring-destructive-ring ring-inset shadow-[inset_0_1px_0_0_rgb(255_255_255/0.12),var(--shadow-edge)] hover:bg-destructive-hover active:bg-destructive-active focus-visible:outline-destructive",
        "destructive-outline":
          "bg-control text-destructive-ink ring-1 ring-destructive-border ring-inset shadow-(--shadow-edge) hover:bg-destructive-surface hover:ring-destructive/45 active:bg-destructive-surface/80 focus-visible:outline-destructive",
        link: "bg-transparent text-primary underline-offset-4 hover:underline",
      },
      // Whole-pixel line-box centering (Kumo discipline):
      // h-9 (36px) & h-10 (40px) use leading-5 (20px) -> 8px / 10px exact gap;
      // h-8 (32px) & h-7 (28px) use leading-4 (16px) -> 8px / 6px exact gap.
      // Leading/trailing icon sides receive optical padding trim.
      size: {
        default:
          "h-9 gap-2 rounded-lg px-4 text-sm leading-5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-7 gap-1 rounded-sm px-2 text-xs leading-4 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-sm px-3 text-xs leading-4 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 rounded-lg px-4 text-sm leading-5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xl: "h-12 gap-2 rounded-lg px-6 text-sm leading-5 font-semibold has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        icon: "size-9 rounded-lg",
        "icon-xs": "size-7 rounded-sm [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-8 rounded-sm [&_svg:not([class*='size-'])]:size-4",
        "icon-lg": "size-10 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  loading = false,
  disabled,
  children,
  ...props
}: ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    loading?: boolean
  }) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-loading={loading ? "true" : undefined}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {loading ? (
        <>
          <span
            aria-hidden="true"
            className="invisible inline-flex items-center justify-center gap-[inherit]"
          >
            {children}
          </span>
          <span className="absolute inset-0 inline-flex items-center justify-center">
            <Spinner label="Memproses" />
          </span>
        </>
      ) : (
        children
      )}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }