import type { Ref } from "react"
import {
  useController,
  type Control,
  type FieldPathByValue,
  type FieldValues,
} from "react-hook-form"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

type SelectOption = { value: string; label: string }
type OptionSelectProps = {
  label: string
  value: string
  options: readonly SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  invalid?: boolean
  onBlur?: () => void
  triggerRef?: Ref<HTMLButtonElement>
}

export function OptionSelect({
  label,
  value,
  options,
  onChange,
  placeholder = label,
  className,
  invalid,
  onBlur,
  triggerRef,
}: OptionSelectProps) {
  return (
    <Select
      value={value || null}
      items={options}
      onValueChange={(selected) => onChange(selected ?? "")}
    >
      <SelectTrigger
        ref={triggerRef}
        className={cn("w-full", className)}
        aria-label={label}
        aria-invalid={invalid}
        onBlur={onBlur}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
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
