"use client"

import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import { cn } from "@/lib/utils"
import { motion, useReducedMotion } from "motion/react"
import {
  type ComponentProps,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useState,
} from "react"
import { EASE_OUT } from "@/components/smoothui/lib/animation"

export interface PopoverProps {
  /** Alignment of the popover relative to the trigger */
  align?: "start" | "center" | "end"
  /** Alignment offset in px */
  alignOffset?: number
  /** Popover content */
  children?: ReactNode
  /** Additional CSS class names for the content */
  className?: string
  /** Callback when the open state changes */
  onOpenChange?: (open: boolean) => void
  /** Controlled open state */
  open?: boolean
  /** Preferred side of the trigger */
  side?: "top" | "right" | "bottom" | "left"
  /** Distance in px from the trigger */
  sideOffset?: number
  /** Trigger element that opens the popover */
  trigger?: ReactNode
}

export type PopoverContentProps = PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >

const POPUP_CLASS =
  "z-50 flex w-72 origin-(--transform-origin) flex-col gap-4 rounded-xl border-0 bg-popover p-4 text-sm leading-normal text-popover-foreground ring-1 ring-line shadow-(--shadow-overlay) outline-hidden"

const getOffsetAxis = (side: "top" | "right" | "bottom" | "left") => {
  switch (side) {
    case "top":
      return { x: 0, y: 3 }
    case "bottom":
      return { x: 0, y: -3 }
    case "left":
      return { x: 3, y: 0 }
    case "right":
      return { x: -3, y: 0 }
  }
}

type TriggerComponent = (props: {
  children?: ReactNode
  nativeButton?: boolean
  render?: ReactElement
}) => ReactElement | null

const renderTrigger = (Trigger: TriggerComponent, trigger: ReactNode) => {
  if (!trigger) {
    return null
  }
  if (isValidElement(trigger)) {
    const element = trigger as ReactElement
    const nativeButton =
      typeof element.type === "string" ? element.type === "button" : true
    return <Trigger nativeButton={nativeButton} render={element} />
  }
  return <Trigger>{trigger}</Trigger>
}

export const PopoverClose = PopoverPrimitive.Close

export const PopoverTrigger = ({
  ...props
}: PopoverPrimitive.Trigger.Props) => (
  <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
)

export const PopoverRoot = ({
  ...props
}: ComponentProps<typeof PopoverPrimitive.Root>) => (
  <PopoverPrimitive.Root data-slot="popover" {...props} />
)

export const PopoverHeader = ({
  className,
  ...props
}: ComponentProps<"div">) => (
  <div
    className={cn("flex flex-col gap-1 text-sm leading-5", className)}
    data-slot="popover-header"
    {...props}
  />
)

export const PopoverTitle = ({
  className,
  ...props
}: PopoverPrimitive.Title.Props) => (
  <PopoverPrimitive.Title
    className={cn("text-sm leading-5 font-semibold text-ink-strong", className)}
    data-slot="popover-title"
    {...props}
  />
)

export const PopoverDescription = ({
  className,
  ...props
}: PopoverPrimitive.Description.Props) => (
  <PopoverPrimitive.Description
    className={cn("text-xs leading-4 text-muted-foreground", className)}
    data-slot="popover-description"
    {...props}
  />
)

/**
 * Anchored popover content adapted for Bangkit ERP (Kumo hairline overlay).
 * Calm opacity + micro-settle without bouncy zoom, respecting prefers-reduced-motion.
 */
export const PopoverContent = ({
  className,
  side = "bottom",
  align = "center",
  alignOffset = 0,
  sideOffset = 4,
  children,
  ...props
}: PopoverContentProps) => {
  const shouldReduceMotion = useReducedMotion()
  const resolvedSide =
    side === "top" || side === "right" || side === "bottom" || side === "left"
      ? side
      : "bottom"
  const offset = getOffsetAxis(resolvedSide)

  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        className="isolate z-50 outline-none"
        data-slot="popover-positioner"
        side={side}
        sideOffset={sideOffset}
      >
        <PopoverPrimitive.Popup
          className={cn(POPUP_CLASS, className)}
          data-slot="popover-content"
          render={
            <motion.div
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, x: 0, y: 0 }}
              initial={
                shouldReduceMotion
                  ? { opacity: 1 }
                  : { opacity: 0, x: offset.x, y: offset.y }
              }
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { duration: 0.14, ease: EASE_OUT }
              }
            />
          }
          {...props}
        >
          {children}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  )
}

/**
 * SmoothUI Popover convenience wrapper adapted for Bangkit ERP.
 */
export default function Popover({
  open,
  onOpenChange,
  trigger,
  children,
  className,
  side = "bottom",
  align = "center",
  alignOffset = 0,
  sideOffset = 4,
}: PopoverProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = open !== undefined
  const isOpen = isControlled ? open : internalOpen

  const handleOpenChange = (next: boolean) => {
    if (!isControlled) {
      setInternalOpen(next)
    }
    onOpenChange?.(next)
  }

  return (
    <PopoverPrimitive.Root
      data-slot="popover"
      onOpenChange={handleOpenChange}
      open={isOpen}
    >
      {renderTrigger(PopoverPrimitive.Trigger, trigger)}
      <PopoverContent
        align={align}
        alignOffset={alignOffset}
        className={className}
        side={side}
        sideOffset={sideOffset}
      >
        {children}
      </PopoverContent>
    </PopoverPrimitive.Root>
  )
}
