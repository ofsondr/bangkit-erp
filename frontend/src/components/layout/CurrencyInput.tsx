import { useRef, useState } from "react"
import {
  useController,
  type Control,
  type FieldPathByValue,
  type FieldValues,
} from "react-hook-form"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { cn } from "@/lib/utils"

function groupThousands(digits: string) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".")
}

function formatCurrencyDisplay(raw: string, trailingComma: boolean) {
  if (!raw) return trailingComma ? "0," : ""
  const normalized = raw.replace(",", ".")
  const dotIndex = normalized.indexOf(".")
  if (dotIndex === -1) {
    const digits = normalized.replace(/\D/g, "")
    if (!digits) return trailingComma ? "0," : ""
    return `${groupThousands(digits)}${trailingComma ? "," : ""}`
  }

  const wholeDigits = normalized.slice(0, dotIndex).replace(/\D/g, "") || "0"
  const fracDigits = normalized
    .slice(dotIndex + 1)
    .replace(/\D/g, "")
    .slice(0, 2)
  return `${groupThousands(wholeDigits)},${fracDigits}`
}

function parseTypedCurrency(typed: string): {
  raw: string
  trailingComma: boolean
} {
  const cleaned = typed.replace(/[^0-9,]/g, "")
  if (!cleaned) return { raw: "", trailingComma: false }

  const commaIndex = cleaned.indexOf(",")
  if (commaIndex === -1) {
    const intPart = cleaned.replace(/^0+(?=\d)/, "").slice(0, 13)
    return { raw: intPart, trailingComma: false }
  }

  const rawInt = cleaned.slice(0, commaIndex)
  const intPart = (rawInt.replace(/^0+(?=\d)/, "") || "0").slice(0, 13)
  const fracPart = cleaned
    .slice(commaIndex + 1)
    .replace(/,/g, "")
    .slice(0, 2)

  if (!fracPart) {
    return { raw: intPart, trailingComma: true }
  }

  return { raw: `${intPart}.${fracPart}`, trailingComma: false }
}

function parsePastedCurrency(text: string): {
  raw: string
  trailingComma: boolean
} {
  const trimmed = text.trim().replace(/^rp\.?\s*/i, "")
  if (!trimmed.includes(",") && /^\d+\.\d{1,2}$/.test(trimmed)) {
    const [whole, frac] = trimmed.split(".")
    const intPart = (whole.replace(/^0+(?=\d)/, "") || "0").slice(0, 13)
    return { raw: `${intPart}.${frac}`, trailingComma: false }
  }
  return parseTypedCurrency(trimmed)
}

function countSignificantChars(text: string) {
  let count = 0
  for (const ch of text) {
    if ((ch >= "0" && ch <= "9") || ch === ",") count += 1
  }
  return count
}

function caretIndexForSignificantCount(formatted: string, targetCount: number) {
  if (targetCount <= 0) return 0
  let seen = 0
  for (let i = 0; i < formatted.length; i += 1) {
    const ch = formatted[i]
    if ((ch >= "0" && ch <= "9") || ch === ",") {
      seen += 1
      if (seen === targetCount) return i + 1
    }
  }
  return formatted.length
}

export function CurrencyInput({
  value,
  onChange,
  onBlur,
  placeholder = "0",
  required = false,
  disabled = false,
  invalid = false,
  ariaLabel,
  className,
}: {
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  placeholder?: string
  required?: boolean
  disabled?: boolean
  invalid?: boolean
  ariaLabel?: string
  className?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [trailingComma, setTrailingComma] = useState(false)
  const display = formatCurrencyDisplay(value, trailingComma)

  function restoreCaret(nextDisplay: string, significantBeforeCaret: number) {
    const pos = caretIndexForSignificantCount(
      nextDisplay,
      significantBeforeCaret
    )
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (el && document.activeElement === el) {
        el.setSelectionRange(pos, pos)
      }
    })
  }

  return (
    <InputGroup
      className={cn(
        "rounded-lg border-input bg-transparent dark:bg-input/30 pointer-coarse:h-11",
        className
      )}
    >
      <InputGroupAddon align="inline-start">
        <InputGroupText className="text-xs font-medium">Rp</InputGroupText>
      </InputGroupAddon>
      <InputGroupInput
        ref={inputRef}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={invalid}
        className="tabular-nums"
        value={display}
        onKeyDown={(event) => {
          if (event.key !== "Backspace") return
          const el = event.currentTarget
          const start = el.selectionStart
          const end = el.selectionEnd
          if (
            start === null ||
            end === null ||
            start !== end ||
            start < 2 ||
            display[start - 1] !== "."
          ) {
            return
          }
          event.preventDefault()
          const nextTyped = display.slice(0, start - 2) + display.slice(start)
          const parsed = parseTypedCurrency(nextTyped)
          const nextDisplay = formatCurrencyDisplay(
            parsed.raw,
            parsed.trailingComma
          )
          const sigBefore = countSignificantChars(display.slice(0, start - 2))
          setTrailingComma(parsed.trailingComma)
          onChange(parsed.raw)
          restoreCaret(nextDisplay, sigBefore)
        }}
        onPaste={(event) => {
          const pasted = event.clipboardData.getData("text")
          if (!pasted) return
          event.preventDefault()
          const el = event.currentTarget
          const start = el.selectionStart ?? display.length
          const end = el.selectionEnd ?? display.length
          const isFullReplace = start === 0 && end === display.length
          const parsed = isFullReplace
            ? parsePastedCurrency(pasted)
            : parseTypedCurrency(
                display.slice(0, start) + pasted + display.slice(end)
              )
          const nextDisplay = formatCurrencyDisplay(
            parsed.raw,
            parsed.trailingComma
          )
          setTrailingComma(parsed.trailingComma)
          onChange(parsed.raw)
          restoreCaret(nextDisplay, countSignificantChars(nextDisplay))
        }}
        onChange={(event) => {
          const typed = event.target.value
          const caret = event.target.selectionStart ?? typed.length
          const sigBefore = countSignificantChars(typed.slice(0, caret))
          const parsed = parseTypedCurrency(typed)
          const nextDisplay = formatCurrencyDisplay(
            parsed.raw,
            parsed.trailingComma
          )
          setTrailingComma(parsed.trailingComma)
          onChange(parsed.raw)
          restoreCaret(nextDisplay, sigBefore)
        }}
        onBlur={() => {
          setTrailingComma(false)
          onBlur?.()
        }}
      />
    </InputGroup>
  )
}

export function FormCurrencyInput<T extends FieldValues>({
  control,
  name,
  placeholder,
  required,
  disabled,
  ariaLabel,
  className,
}: {
  control: Control<T>
  name: FieldPathByValue<T, string>
  placeholder?: string
  required?: boolean
  disabled?: boolean
  ariaLabel?: string
  className?: string
}) {
  const { field, fieldState } = useController({ control, name })

  return (
    <CurrencyInput
      value={String(field.value ?? "")}
      onChange={field.onChange}
      onBlur={field.onBlur}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      invalid={fieldState.invalid}
      ariaLabel={ariaLabel}
      className={className}
    />
  )
}
