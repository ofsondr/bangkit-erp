"use client"

import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { cn } from "@/lib/utils"
import { Command as CommandPrimitive } from "cmdk"
import { motion, useReducedMotion } from "motion/react"
import {
  type ComponentProps,
  type Ref,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react"
import { Check, ChevronDown, Search } from "@/components/icons"
import { EASE_OUT } from "@/components/smoothui/lib/animation"
import { spring } from "@/components/smoothui/lib/springs"
import Spinner from "@/components/smoothui/spinner"

export interface ComboboxOption {
  /** Whether the option is disabled */
  disabled?: boolean
  /** Optional extra search terms that are matched without being displayed */
  keywords?: readonly string[]
  /** The display label for the option */
  label: string
  /** The value of the option */
  value: string
}

export interface ComboboxProps {
  /** Accessible label for the combobox */
  "aria-label"?: string
  /** ID of element that labels this combobox */
  "aria-labelledby"?: string
  /** Validation state for form integration */
  "aria-invalid"?: boolean
  /** Additional CSS class names for the trigger button */
  className?: string
  /** Additional CSS class names for the popover content */
  contentClassName?: string
  /** Allow clicking the active option again to clear selection (default false for ERP fields) */
  clearable?: boolean
  /** Initially selected value when uncontrolled */
  defaultValue?: string
  /** Whether the combobox is disabled */
  disabled?: boolean
  /** Text shown when no results match */
  emptyText?: string
  /** Text shown while async search is loading */
  loadingText?: string
  /** Blur handler forwarded to the trigger */
  onBlur?: () => void
  /** Async search callback — receives the query string, returns filtered options */
  onSearch?: (query: string) => Promise<ComboboxOption[]>
  /** Callback when the selected value changes */
  onValueChange?: (value: string) => void
  /** Static list of options (used when onSearch is not provided) */
  options?: readonly ComboboxOption[]
  /** Placeholder text for the trigger button */
  placeholder?: string
  /** Debounce delay in ms for the onSearch callback */
  searchDebounce?: number
  /** Placeholder text for the search input */
  searchPlaceholder?: string
  /** Trigger height variant */
  size?: "sm" | "default"
  /** Trigger button ref (e.g. react-hook-form focus management) */
  triggerRef?: Ref<HTMLButtonElement>
  /** The controlled selected value. Omit for uncontrolled use. */
  value?: string
}

const Command = ({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive>) => (
  <CommandPrimitive
    className={cn(
      "flex h-full w-full flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground",
      className
    )}
    data-slot="command"
    {...props}
  />
)

const CommandInput = ({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Input>) => (
  <div
    className="flex h-9 items-center gap-2 border-b border-hairline px-3"
    data-slot="command-input-wrapper"
  >
    <Search
      aria-hidden="true"
      className="size-4 shrink-0 text-muted-foreground"
    />
    <CommandPrimitive.Input
      className={cn(
        "flex h-full w-full bg-transparent py-2 text-sm leading-5 text-foreground outline-hidden placeholder:text-ink-placeholder disabled:cursor-not-allowed disabled:text-ink-inactive",
        className
      )}
      data-slot="command-input"
      {...props}
    />
  </div>
)

const CommandList = ({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.List>) => (
  <CommandPrimitive.List
    className={cn(
      "max-h-72 min-h-24 scroll-py-1 overflow-x-hidden overflow-y-auto",
      className
    )}
    data-slot="command-list"
    {...props}
  />
)

const CommandEmpty = ({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Empty>) => (
  <CommandPrimitive.Empty
    className={cn(
      "px-3 py-6 text-center text-sm leading-5 text-muted-foreground",
      className
    )}
    data-slot="command-empty"
    {...props}
  />
)

const CommandGroup = ({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Group>) => (
  <CommandPrimitive.Group
    className={cn(
      "overflow-hidden p-1 text-foreground [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:leading-4 [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground",
      className
    )}
    data-slot="command-group"
    {...props}
  />
)

// Concentric radius: 12px (Popover rounded-xl) - 4px (CommandGroup p-1) = 8px (rounded-lg)
const CommandItem = ({
  className,
  ...props
}: ComponentProps<typeof CommandPrimitive.Item>) => (
  <CommandPrimitive.Item
    className={cn(
      "relative flex cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-8 pl-2.5 text-sm leading-5 text-foreground outline-hidden transition-colors duration-100 select-none",
      "data-[selected=true]:bg-tint data-[selected=true]:text-ink-strong",
      "data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
      "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
      className
    )}
    data-slot="command-item"
    {...props}
  />
)

/**
 * SmoothUI Combobox adapted for Bangkit ERP (Kumo / Astryx / Bangkit Navy).
 * Built on @base-ui/react/popover + cmdk + Hugeicons + SmoothUI Spinner so it
 * integrates seamlessly inside Base UI Dialogs/Sheets with zero clipped fonts.
 */
export default function Combobox({
  value: valueProp,
  defaultValue = "",
  onValueChange,
  options: staticOptions,
  onSearch,
  searchDebounce = 300,
  placeholder = "Pilih opsi…",
  searchPlaceholder = "Cari…",
  emptyText = "Tidak ada hasil.",
  loadingText = "Memuat…",
  clearable = false,
  disabled = false,
  size = "default",
  className,
  contentClassName,
  onBlur,
  triggerRef,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-invalid": ariaInvalid,
}: ComboboxProps) {
  const shouldReduceMotion = useReducedMotion()
  const [open, setOpen] = useState(false)
  const [internalValue, setInternalValue] = useState(defaultValue)
  const value = valueProp ?? internalValue
  const [query, setQuery] = useState("")
  const [asyncOptions, setAsyncOptions] = useState<ComboboxOption[]>([])
  const [loading, setLoading] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasLoadedInitialRef = useRef(false)

  const displayOptions = onSearch ? asyncOptions : (staticOptions ?? [])

  const selectedLabel = (() => {
    const pools = [staticOptions, asyncOptions, displayOptions].filter(
      (list): list is readonly ComboboxOption[] => Boolean(list?.length)
    )
    for (const pool of pools) {
      const match = pool.find((opt) => opt.value === value)
      if (match) {
        return match.label
      }
    }
    return undefined
  })()

  const handleSearch = useCallback(
    (searchQuery: string) => {
      setQuery(searchQuery)

      if (!onSearch) {
        return
      }

      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
      }

      debounceRef.current = setTimeout(async () => {
        setLoading(true)
        try {
          const results = await onSearch(searchQuery)
          setAsyncOptions(results)
        } finally {
          setLoading(false)
        }
      }, searchDebounce)
    },
    [onSearch, searchDebounce]
  )

  useEffect(() => {
    if (!(open && onSearch) || hasLoadedInitialRef.current || loading) {
      return
    }
    hasLoadedInitialRef.current = true
    setLoading(true)
    onSearch("")
      .then((results) => {
        setAsyncOptions(results)
      })
      .finally(() => {
        setLoading(false)
      })
  }, [open, onSearch, loading])

  useEffect(
    () => () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
      }
    },
    []
  )

  const handleSelect = (selectedValue: string) => {
    const newValue =
      clearable && selectedValue === value ? "" : selectedValue
    if (valueProp === undefined) {
      setInternalValue(newValue)
    }
    onValueChange?.(newValue)
    setQuery("")
    setOpen(false)
  }

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (!nextOpen) {
      setQuery("")
    }
  }

  return (
    <PopoverPrimitive.Root
      data-slot="combobox"
      onOpenChange={handleOpenChange}
      open={open}
    >
      <PopoverPrimitive.Trigger
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-invalid={ariaInvalid}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn(
          "flex w-full min-w-0 max-w-full cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-lg border-0 bg-control py-2 pr-2.5 pl-3 text-left text-sm leading-5 text-foreground whitespace-nowrap ring-1 ring-line-control ring-inset shadow-(--shadow-edge) transition-[background-color,box-shadow,color] duration-150 outline-none select-none",
          "hover:ring-line-control-hover",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--ring)_16%,transparent)]",
          "disabled:cursor-not-allowed disabled:bg-recessed disabled:text-ink-inactive disabled:ring-hairline disabled:shadow-none",
          "aria-invalid:ring-destructive aria-invalid:focus-visible:ring-destructive aria-invalid:focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--destructive)_18%,transparent)]",
          size === "sm"
            ? "h-8 rounded-sm py-1.5 text-xs leading-4"
            : "h-9 rounded-lg py-2 text-sm leading-5",
          className
        )}
        data-placeholder={!selectedLabel ? "" : undefined}
        data-size={size}
        data-slot="combobox-trigger"
        disabled={disabled}
        onBlur={onBlur}
        ref={triggerRef}
        role="combobox"
        type="button"
      >
        <span
          className={cn(
            "block min-w-0 flex-1 truncate",
            size === "sm" ? "leading-4" : "leading-5",
            !selectedLabel && "text-ink-placeholder"
          )}
        >
          {selectedLabel ?? placeholder}
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          aria-hidden="true"
          className="pointer-events-none flex size-4 shrink-0 items-center justify-center text-muted-foreground"
          transition={shouldReduceMotion ? { duration: 0 } : spring.moderate}
        >
          <ChevronDown className="size-4" />
        </motion.span>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          align="start"
          className="isolate z-50 outline-none"
          side="bottom"
          sideOffset={4}
        >
          <PopoverPrimitive.Popup
            className={cn(
              "z-50 w-(--anchor-width) min-w-56 origin-(--transform-origin) rounded-xl border-0 bg-popover p-0 text-popover-foreground ring-1 ring-line shadow-(--shadow-overlay) outline-hidden",
              contentClassName
            )}
            data-slot="combobox-content"
            render={
              <motion.div
                animate={
                  shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }
                }
                initial={
                  shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -3 }
                }
                transition={
                  shouldReduceMotion
                    ? { duration: 0 }
                    : { duration: 0.14, ease: EASE_OUT }
                }
              />
            }
          >
            <Command shouldFilter={!onSearch}>
              <CommandInput
                onValueChange={handleSearch}
                placeholder={searchPlaceholder}
                value={query}
              />
              <CommandList className="relative">
                {loading ? (
                  <div
                    aria-busy="true"
                    aria-live="polite"
                    className="flex min-h-24 items-center justify-center gap-2 bg-popover/90 text-sm leading-5 text-muted-foreground"
                  >
                    <Spinner label={loadingText} size="sm" />
                    <span>{loadingText}</span>
                  </div>
                ) : null}

                {!loading ? <CommandEmpty>{emptyText}</CommandEmpty> : null}

                {!loading && displayOptions.length > 0 ? (
                  <CommandGroup>
                    {displayOptions.map((option) => {
                      const isSelected = value === option.value
                      return (
                        <CommandItem
                          disabled={option.disabled}
                          key={option.value}
                          keywords={[
                            option.label,
                            option.value,
                            ...(option.keywords ?? []),
                          ].filter(Boolean)}
                          onSelect={() => handleSelect(option.value)}
                          value={`${option.label} ${option.value}`}
                        >
                          <span className="block min-w-0 flex-1 truncate leading-5">
                            {option.label}
                          </span>
                          {isSelected ? (
                            <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center text-primary">
                              <Check aria-hidden="true" className="size-4" />
                            </span>
                          ) : null}
                        </CommandItem>
                      )
                    })}
                  </CommandGroup>
                ) : null}
              </CommandList>
            </Command>
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}
