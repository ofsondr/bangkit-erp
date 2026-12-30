"use client"

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { cn } from "@/lib/utils"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import type { ComponentPropsWithRef } from "react"
import { useState } from "react"
import { spring } from "@/components/smoothui/lib/springs"

interface CheckboxOwnProps {
  /** Accessible name, for checkboxes without a visible <label> */
  "aria-label"?: string
  /** ID of the element labelling the checkbox */
  "aria-labelledby"?: string
  /** Whether the checkbox is checked (controlled). Omit for uncontrolled use. */
  checked?: boolean
  /** Optional CSS class */
  className?: string
  /** Initial checked state when uncontrolled */
  defaultChecked?: boolean
  /** Whether the checkbox is disabled */
  disabled?: boolean
  /** ID for label association */
  id?: string
  /** Whether the checkbox is in an indeterminate state */
  indeterminate?: boolean
  /** Name attribute for form submission */
  name?: string
  /** Callback when the checked state changes */
  onCheckedChange?: (checked: boolean) => void
  /** Whether the checkbox is required */
  required?: boolean
  /** Value attribute for form submission */
  value?: string
}

type CheckboxNativeProps = Omit<
  ComponentPropsWithRef<"button">,
  keyof CheckboxOwnProps | "children" | "defaultValue" | "onChange" | "type"
>

export type CheckboxProps = CheckboxOwnProps & CheckboxNativeProps

const CheckmarkPath = motion.path
const MotionSvg = motion.svg

/**
 * SmoothUI Checkbox adapted for Bangkit ERP (Kumo / Astryx / Bangkit Navy).
 * Animated SVG checkmark stroke, Bangkit Navy active state (bg-primary / ring-primary-ring),
 * hairline ring-inset contour (zero layout shift), and prefers-reduced-motion support.
 */
export default function Checkbox({
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  checked: checkedProp,
  defaultChecked = false,
  indeterminate = false,
  onCheckedChange,
  disabled = false,
  className,
  name,
  value,
  id,
  required,
  ...props
}: CheckboxProps) {
  const shouldReduceMotion = useReducedMotion()
  const [internalChecked, setInternalChecked] = useState(defaultChecked)
  const checked = checkedProp ?? internalChecked

  const checkedState = checked ? "checked" : "unchecked"
  const derivedState = indeterminate ? "indeterminate" : checkedState

  return (
    <CheckboxPrimitive.Root
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      checked={checked}
      className={cn(
        "peer relative flex size-4 shrink-0 cursor-pointer appearance-none items-center justify-center rounded-xs border-0 bg-control p-0 ring-1 ring-line-control ring-inset shadow-(--shadow-edge) transition-[background-color,box-shadow] duration-150 outline-none",
        "group-has-disabled/field:opacity-50 after:absolute after:-inset-x-3 after:-inset-y-2",
        "hover:ring-line-control-hover",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        "disabled:cursor-not-allowed disabled:bg-recessed disabled:ring-hairline disabled:opacity-55",
        "aria-invalid:ring-destructive",
        "data-checked:bg-primary data-checked:text-primary-foreground data-checked:ring-primary-ring",
        "data-indeterminate:bg-primary data-indeterminate:text-primary-foreground data-indeterminate:ring-primary-ring",
        className
      )}
      data-slot="checkbox"
      disabled={disabled}
      id={id}
      indeterminate={indeterminate}
      name={name}
      nativeButton
      onCheckedChange={(next) => {
        if (checkedProp === undefined) {
          setInternalChecked(next)
        }
        onCheckedChange?.(next)
      }}
      render={<button type="button" {...props} />}
      required={required}
      value={value}
    >
      <CheckboxPrimitive.Indicator
        className="grid place-content-center text-current"
        data-slot="checkbox-indicator"
        keepMounted
      >
        <AnimatePresence mode="wait">
          {derivedState === "checked" && (
            <MotionSvg
              animate={{ opacity: 1 }}
              aria-hidden="true"
              className="size-3"
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              fill="none"
              focusable="false"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
              key="check"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.5}
              transition={shouldReduceMotion ? { duration: 0 } : spring.fast}
              viewBox="0 0 24 24"
            >
              <CheckmarkPath
                animate={shouldReduceMotion ? { pathLength: 1 } : { pathLength: 1 }}
                d="M20 6L9 17l-5-5"
                initial={shouldReduceMotion ? { pathLength: 1 } : { pathLength: 0 }}
                transition={
                  shouldReduceMotion ? { duration: 0 } : spring.moderate
                }
              />
            </MotionSvg>
          )}
          {derivedState === "indeterminate" && (
            <MotionSvg
              animate={{ opacity: 1 }}
              aria-hidden="true"
              className="size-3"
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              fill="none"
              focusable="false"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
              key="indeterminate"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.5}
              transition={shouldReduceMotion ? { duration: 0 } : spring.fast}
              viewBox="0 0 24 24"
            >
              <CheckmarkPath
                animate={{ pathLength: 1 }}
                d="M5 12h14"
                initial={shouldReduceMotion ? { pathLength: 1 } : { pathLength: 0 }}
                transition={
                  shouldReduceMotion ? { duration: 0 } : spring.moderate
                }
              />
            </MotionSvg>
          )}
        </AnimatePresence>
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}
