import type { Ref } from "react"
import {
  useController,
  type Control,
  type FieldPathByValue,
  type FieldValues,
} from "react-hook-form"
import SmoothCombobox from "@/components/smoothui/combobox"
import SmoothSelect from "@/components/smoothui/select"
import { cn } from "@/lib/utils"

export type SelectOption = {
  value: string
  label: string
  disabled?: boolean
  keywords?: readonly string[]
}

export type OptionSelectProps = {
  label: string
  value: string
  options: readonly SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  contentClassName?: string
  invalid?: boolean
  disabled?: boolean
  size?: "sm" | "default"
  onBlur?: () => void
  triggerRef?: Ref<HTMLButtonElement>
  /** Use SmoothUI searchable Combobox instead of standard Select */
  searchable?: boolean
  searchPlaceholder?: string
  emptyText?: string
  clearable?: boolean
}

export function OptionSelect({
  label,
  value,
  options,
  onChange,
  placeholder = label,
  className,
  contentClassName,
  invalid,
  disabled,
  size = "default",
  onBlur,
  triggerRef,
  searchable = false,
  searchPlaceholder,
  emptyText,
  clearable = false,
}: OptionSelectProps) {
  if (searchable) {
    return (
      <SmoothCombobox
        aria-invalid={invalid}
        aria-label={label}
        className={cn("w-full", className)}
        clearable={clearable}
        contentClassName={contentClassName}
        disabled={disabled}
        emptyText={emptyText}
        onBlur={onBlur}
        onValueChange={onChange}
        options={options}
        placeholder={placeholder}
        searchPlaceholder={searchPlaceholder ?? `Cari ${label.toLowerCase()}…`}
        size={size}
        triggerRef={triggerRef}
        value={value}
      />
    )
  }

  return (
    <SmoothSelect
      aria-invalid={invalid}
      aria-label={label}
      className={cn("w-full", className)}
      contentClassName={contentClassName}
      disabled={disabled}
      onBlur={onBlur}
      onValueChange={onChange}
      options={options}
      placeholder={placeholder}
      ref={triggerRef}
      size={size}
      value={value}
    />
  )
}

export function FormSelect<T extends FieldValues>({
  control,
  name,
  afterChange,
  ...props
}: Omit<
  OptionSelectProps,
  "onChange" | "value" | "onBlur" | "invalid" | "triggerRef"
> & {
  control: Control<T>
  name: FieldPathByValue<T, string>
  afterChange?: (value: string) => void
}) {
  const { field, fieldState } = useController({ control, name })
  return (
    <OptionSelect
      {...props}
      value={String(field.value ?? "")}
      invalid={fieldState.invalid}
      onBlur={field.onBlur}
      triggerRef={field.ref}
      onChange={(value) => {
        field.onChange(value)
        afterChange?.(value)
      }}
    />
  )
}

export function OptionCombobox(
  props: Omit<OptionSelectProps, "searchable">
) {
  return <OptionSelect {...props} searchable />
}

export function FormCombobox<T extends FieldValues>(
  props: Omit<
    OptionSelectProps,
    "onChange" | "value" | "onBlur" | "invalid" | "triggerRef" | "searchable"
  > & {
    control: Control<T>
    name: FieldPathByValue<T, string>
    afterChange?: (value: string) => void
  }
) {
  return <FormSelect {...props} searchable />
}
