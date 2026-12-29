import { cn } from "cn"
import { Loader } from "@/components/icons"

function Spinner({
  className,
  children: _children,
  ...props
}: React.ComponentProps<typeof Loader>) {
  void _children
  return (
    <Loader
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  )
}

export { Spinner }
