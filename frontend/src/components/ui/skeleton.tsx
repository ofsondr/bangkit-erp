import * as React from "react"
import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn(
        "rounded-sm bg-recessed motion-safe:animate-pulse",
        className
      )}
      {...props}
    />
  )
}

const skeletonLineSizes = {
  xs: "h-4",
  sm: "h-5",
  base: "h-6",
  lg: "h-7",
  metric: "h-8",
} as const

function SkeletonLine({
  size = "sm",
  className,
  ...props
}: React.ComponentProps<"div"> & {
  size?: keyof typeof skeletonLineSizes
}) {
  return (
    <Skeleton
      data-slot="skeleton-line"
      className={cn(skeletonLineSizes[size], "w-full", className)}
      {...props}
    />
  )
}

export { Skeleton, SkeletonLine }
