import type { ComponentPropsWithRef } from "react"

export interface SelectOptionProps {
  /** Whether the option is disabled */
  disabled?: boolean
  /** The display label for the option */
  label: string
  /** The value of the option */
  value: string
}

export interface SelectGroupOption {
  /** Label for the group */
  label: string
  /** Options within this group */
  options: readonly SelectOptionProps[]
}

interface SelectOwnProps {
  /** Accessible label for the select */
  "aria-label"?: string
  /** ID of element that labels this select */
  "aria-labelledby"?: string
  /** Additional CSS class names for the trigger */
  className?: string
  /** Additional CSS class names for the content dropdown */
  contentClassName?: string
  /** The default value (uncontrolled) */
  defaultValue?: string
  /** Whether the select is disabled */
  disabled?: boolean
  /** Grouped options */
  groups?: readonly SelectGroupOption[]
  /** The name attribute for form submission */
  name?: string
  /** Callback when the value changes */
  onValueChange?: (value: string) => void
  /** Flat list of options */
  options?: readonly SelectOptionProps[]
  /** Placeholder text when no value is selected */
  placeholder?: string
  /** Whether the select is required */
  required?: boolean
  /** The size of the trigger */
  size?: "sm" | "default"
  /** The controlled value of the select */
  value?: string
}

type SelectNativeProps = Omit<
  ComponentPropsWithRef<"button">,
  | keyof SelectOwnProps
  | "children"
  | "defaultValue"
  | "onChange"
  | "onClick"
  | "role"
  | "type"
>

export type SelectProps = SelectOwnProps & SelectNativeProps
