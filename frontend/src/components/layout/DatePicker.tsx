import { useState } from "react"
import { format, isValid, parseISO } from "date-fns"
import { id as idLocale } from "date-fns/locale"
import { Calendar as CalendarGlyph, X } from "@/components/icons"
import {
  useController,
  type Control,
  type FieldPathByValue,
  type FieldValues,
} from "react-hook-form"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { tanggal } from "@/utils/format"

function toDate(value: string | null | undefined): Date | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined
  const parsed = parseISO(value.trim())
  return isValid(parsed) ? parsed : undefined
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Pilih tanggal",
  label,
  clearable = false,
  invalid = false,
  onBlur,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label: string
  clearable?: boolean
  invalid?: boolean
  onBlur?: () => void
}) {
  const [open, setOpen] = useState(false)
  const selected = toDate(value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            aria-label={label}
            aria-invalid={invalid}
            onBlur={onBlur}
            className={cn(
              "w-full justify-start rounded-lg bg-control px-3 font-normal ring-1 ring-line-control ring-inset shadow-(--shadow-edge) hover:bg-control hover:ring-line-control-hover",
              !selected && "text-ink-placeholder"
            )}
          />
        }
      >
        <CalendarGlyph aria-hidden data-icon="inline-start" />
        <span className="truncate">
          {selected ? tanggal(value) : placeholder}
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          locale={idLocale}
          selected={selected}
          defaultMonth={selected}
          captionLayout="dropdown"
          onSelect={(date) => {
            if (!date) return
            onChange(format(date, "yyyy-MM-dd"))
            setOpen(false)
          }}
        />
        {clearable && selected && (
          <div className="border-t border-hairline p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                onChange("")
                setOpen(false)
              }}
            >
              <X aria-hidden data-icon="inline-start" />
              Hapus tanggal
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

export function FormDatePicker<T extends FieldValues>({
  control,
  name,
  label,
  placeholder,
  clearable,
}: {
  control: Control<T>
  name: FieldPathByValue<T, string>
  label: string
  placeholder?: string
  clearable?: boolean
}) {
  const { field, fieldState } = useController({ control, name })

  return (
    <DatePicker
      label={label}
      placeholder={placeholder}
      clearable={clearable}
      value={String(field.value ?? "")}
      invalid={fieldState.invalid}
      onBlur={field.onBlur}
      onChange={field.onChange}
    />
  )
}
