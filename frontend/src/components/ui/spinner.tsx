import { cva, type VariantProps } from "class-variance-authority"
import SmoothSpinner, {
  type SpinnerProps,
} from "@/components/smoothui/spinner"

const spinnerVariants = cva("shrink-0 text-current", {
  variants: {
    size: {
      xs: "size-3",
      sm: "size-3.5",
      default: "size-4",
      lg: "size-5",
    },
  },
  defaultVariants: {
    size: "default",
  },
})

function Spinner({
  className,
  size = "default",
  label = "Memuat",
  ...props
}: Omit<SpinnerProps, "size"> &
  VariantProps<typeof spinnerVariants> & {
    label?: string
  }) {
  return (
    <SmoothSpinner
      className={className}
      label={label}
      size={size ?? "default"}
      {...props}
    />
  )
}

export { Spinner, spinnerVariants }
