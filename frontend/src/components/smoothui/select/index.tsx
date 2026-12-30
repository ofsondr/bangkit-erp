"use client"

import { Select as SelectPrimitive } from "@base-ui/react/select"
import { cn } from "@/lib/utils"
import { motion, useReducedMotion } from "motion/react"
import {
  type ReactNode,
  type RefObject,
  useMemo,
  useRef,
  useState,
} from "react"
import { Check, ChevronDown, ChevronUp } from "@/components/icons"
import { EASE_OUT } from "@/components/smoothui/lib/animation"
import { spring } from "@/components/smoothui/lib/springs"
import {
  useFluidHover,
  useRegisterFluidHoverItem,
} from "@/components/smoothui/lib/use-fluid-hover"
import { FluidHoverHighlight } from "../fluid-hover-highlight"
import type { SelectOptionProps, SelectProps } from "./select.types"

export type {
  SelectGroupOption,
  SelectOptionProps,
  SelectProps,
} from "./select.types"

function FluidSelectOption({
  option,
  index,
  registerItem,
}: {
  option: SelectOptionProps
  index: number
  registerItem: (index: number, el: HTMLElement | null) => void
}) {
  const itemRef = useRef<HTMLDivElement>(null)
  useRegisterFluidHoverItem(registerItem, index, itemRef)

  return (
    <SelectPrimitive.Item
      className={cn(
        "relative z-10 flex w-full cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-8 pl-2.5 text-sm leading-5 text-foreground outline-hidden transition-colors duration-100 select-none",
        "data-highlighted:text-ink-strong data-[fluid-hover-active]:text-ink-strong",
        "group-not-data-[fluid-hover-active-index]/list:data-highlighted:bg-tint",
        "data-disabled:pointer-events-none data-disabled:opacity-50"
      )}
      data-slot="select-item"
      disabled={option.disabled}
      ref={itemRef}
      value={option.value}
    >
      <SelectPrimitive.ItemText className="block min-w-0 flex-1 truncate leading-5">
        {option.label}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator
        render={
          <span className="pointer-events-none absolute right-2 flex size-4 items-center justify-center text-primary" />
        }
      >
        <Check aria-hidden="true" className="size-4" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

function FluidSelectList({
  options,
  groups,
}: {
  options?: readonly SelectOptionProps[]
  groups?: SelectProps["groups"]
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const hover = useFluidHover(listRef as RefObject<HTMLElement | null>, {
    gapClick: false,
    isItemDisabled: (el) => el.hasAttribute("data-disabled"),
  })

  const rendered: ReactNode[] = []
  let idx = 0

  if (options && options.length > 0) {
    rendered.push(
      <SelectPrimitive.Group
        className="scroll-my-1 p-1"
        data-slot="select-group"
        key="flat-options"
      >
        {options.map((opt) => {
          const itemIndex = idx++
          return (
            <FluidSelectOption
              index={itemIndex}
              key={opt.value}
              option={opt}
              registerItem={hover.registerItem}
            />
          )
        })}
      </SelectPrimitive.Group>
    )
  }

  if (groups && groups.length > 0) {
    groups.forEach((group, groupIdx) => {
      rendered.push(
        <SelectPrimitive.Group
          className="scroll-my-1 p-1"
          data-slot="select-group"
          key={group.label}
        >
          {groupIdx > 0 ? (
            <SelectPrimitive.Separator
              className="pointer-events-none -mx-1 my-1 h-px bg-hairline"
              data-slot="select-separator"
            />
          ) : null}
          <SelectPrimitive.GroupLabel
            className="px-2.5 py-1.5 text-xs leading-4 font-semibold text-muted-foreground"
            data-slot="select-label"
          >
            {group.label}
          </SelectPrimitive.GroupLabel>
          {group.options.map((opt) => {
            const itemIndex = idx++
            return (
              <FluidSelectOption
                index={itemIndex}
                key={opt.value}
                option={opt}
                registerItem={hover.registerItem}
              />
            )
          })}
        </SelectPrimitive.Group>
      )
    })
  }

  return (
    <SelectPrimitive.List
      className="group/list relative"
      ref={listRef}
      {...hover.handlers}
    >
      <FluidHoverHighlight
        className="z-0 rounded-lg bg-tint"
        hover={hover}
      />
      {rendered}
    </SelectPrimitive.List>
  )
}

/**
 * SmoothUI Select adapted for Bangkit ERP (Kumo / Astryx / Bangkit Navy).
 * Built on @base-ui/react/select for native Dialog/Sheet focus-trap safety,
 * SmoothUI FluidHoverHighlight glide, rotating Hugeicons chevron, concentric
 * 12px/8px radii, and whole-pixel leading-5 text with zero descender clipping.
 */
export default function Select({
  value: controlledValue,
  defaultValue,
  onValueChange,
  placeholder = "Pilih opsi",
  disabled = false,
  required = false,
  name,
  options,
  groups,
  className,
  contentClassName,
  size = "default",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ref,
  ...props
}: SelectProps) {
  const shouldReduceMotion = useReducedMotion()
  const [open, setOpen] = useState(false)

  const items = useMemo(() => {
    const flat: SelectOptionProps[] = []
    if (options) {
      flat.push(...options)
    }
    if (groups) {
      for (const group of groups) {
        flat.push(...group.options)
      }
    }
    return flat
  }, [options, groups])

  const normalizedValue =
    controlledValue === undefined ? undefined : controlledValue || null
  const normalizedDefault =
    defaultValue === undefined ? undefined : defaultValue || null

  return (
    <SelectPrimitive.Root
      defaultValue={normalizedDefault}
      disabled={disabled}
      items={items}
      name={name}
      onOpenChange={setOpen}
      onValueChange={(next) => {
        onValueChange?.(next ?? "")
      }}
      open={open}
      required={required}
      value={normalizedValue}
    >
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn(
          "flex w-full min-w-0 max-w-full cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-lg border-0 bg-control py-2 pr-2.5 pl-3 text-sm leading-5 text-foreground whitespace-nowrap ring-1 ring-line-control ring-inset shadow-(--shadow-edge) transition-[background-color,box-shadow,color] duration-150 outline-none select-none",
          "hover:ring-line-control-hover",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--ring)_16%,transparent)]",
          "disabled:cursor-not-allowed disabled:bg-recessed disabled:text-ink-inactive disabled:ring-hairline disabled:shadow-none",
          "aria-invalid:ring-destructive aria-invalid:focus-visible:ring-destructive aria-invalid:focus-visible:shadow-[0_0_0_3px_color-mix(in_oklch,var(--destructive)_18%,transparent)]",
          "data-placeholder:text-ink-placeholder",
          size === "sm"
            ? "h-8 rounded-sm py-1.5 text-xs leading-4"
            : "h-9 rounded-lg py-2 text-sm leading-5",
          className
        )}
        data-size={size}
        data-slot="select-trigger"
        ref={ref}
        {...props}
      >
        <SelectPrimitive.Value
          className={cn(
            "block min-w-0 flex-1 truncate text-left",
            size === "sm" ? "leading-4" : "leading-5"
          )}
          data-slot="select-value"
          placeholder={placeholder}
        />
        <SelectPrimitive.Icon
          render={
            <motion.span
              animate={{ rotate: open ? 180 : 0 }}
              aria-hidden="true"
              className="pointer-events-none flex size-4 shrink-0 items-center justify-center text-muted-foreground"
              transition={
                shouldReduceMotion ? { duration: 0 } : spring.moderate
              }
            />
          }
        >
          <ChevronDown className="pointer-events-none size-4" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner
          align="start"
          alignItemWithTrigger={false}
          className="isolate z-50"
          side="bottom"
          sideOffset={4}
        >
          <SelectPrimitive.Popup
            className={cn(
              "relative isolate z-50 max-h-(--available-height) min-w-(--anchor-width) origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-xl border-0 bg-popover text-popover-foreground ring-1 ring-line shadow-(--shadow-overlay) outline-hidden",
              contentClassName
            )}
            data-slot="select-content"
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
            <SelectPrimitive.ScrollUpArrow
              className="top-0 z-20 flex w-full cursor-default items-center justify-center bg-popover py-1 text-muted-foreground [&_svg:not([class*='size-'])]:size-4"
              data-slot="select-scroll-up-button"
            >
              <ChevronUp aria-hidden="true" />
            </SelectPrimitive.ScrollUpArrow>
            <FluidSelectList groups={groups} options={options} />
            <SelectPrimitive.ScrollDownArrow
              className="bottom-0 z-20 flex w-full cursor-default items-center justify-center bg-popover py-1 text-muted-foreground [&_svg:not([class*='size-'])]:size-4"
              data-slot="select-scroll-down-button"
            >
              <ChevronDown aria-hidden="true" />
            </SelectPrimitive.ScrollDownArrow>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}
