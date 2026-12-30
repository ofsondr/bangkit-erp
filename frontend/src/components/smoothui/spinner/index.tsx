"use client"

import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

export type SpinnerSize = "xs" | "sm" | "default" | "md" | "lg"

export interface SpinnerProps extends Omit<ComponentProps<"span">, "children"> {
  /** Accessible name when no visible label is shown */
  "aria-label"?: string
  /** Alias for aria-label (Bangkit ERP Spinner compatibility) */
  label?: string
  /** Visual size locked to Bangkit ERP icon scale (12/14/16/20px) */
  size?: SpinnerSize
}

const SIZE_CLASS: Record<SpinnerSize, string> = {
  xs: "size-3",
  sm: "size-3.5",
  default: "size-4",
  md: "size-4",
  lg: "size-5",
}

/**
 * Minimal crisp SVG spinner for Bangkit ERP.
 * Inherits text-current, uses GPU-composited CSS spin, and respects prefers-reduced-motion.
 */
export default function Spinner({
  "aria-label": ariaLabel,
  label = "Memuat",
  className,
  size = "default",
  ...props
}: SpinnerProps) {
  return (
    <span
      aria-label={ariaLabel ?? label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center text-current",
        className
      )}
      data-slot="spinner"
      role="status"
      {...props}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        className={cn(
          "motion-safe:animate-[spin_0.75s_linear_infinite]",
          SIZE_CLASS[size]
        )}
      >
        <circle
          cx="12"
          cy="12"
          r="9"
          stroke="currentColor"
          strokeWidth="2.25"
          className="opacity-20"
        />
        <path
          d="M21 12a9 9 0 0 0-9-9"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}
