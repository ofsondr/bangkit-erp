"use client"

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import { cn } from "@/lib/utils"
import { cva } from "class-variance-authority"
import {
  type ComponentProps,
  createContext,
  useContext,
  useState,
} from "react"
import { useHydrationSafeReducedMotion } from "@/components/smoothui/lib/hydration-motion"
import {
  activeTabIndicatorStyle,
  composeIndicatorStyle,
  type IndicatorVariant,
  TabsMeasureValueContext,
  useActiveTabIndicatorBox,
} from "./use-active-tab-indicator"

export type TabsVariant = IndicatorVariant

export type TabsRootProps = ComponentProps<typeof TabsPrimitive.Root> & {
  className?: string
}

export type TabsListProps = ComponentProps<typeof TabsPrimitive.List> & {
  /** Visual style for the list + sliding indicator */
  variant?: TabsVariant
  /** Render the sliding active indicator automatically (default true) */
  showIndicator?: boolean
  className?: string
}

export type TabsTabProps = ComponentProps<typeof TabsPrimitive.Tab> & {
  className?: string
}

export type TabsPanelProps = ComponentProps<typeof TabsPrimitive.Panel> & {
  /** Crossfade panels with opacity when true */
  animated?: boolean
  className?: string
}

export type TabsIndicatorProps = ComponentProps<
  typeof TabsPrimitive.Indicator
> & {
  className?: string
}

export type TabsProps = TabsRootProps

const TabsVariantContext = createContext<TabsVariant>("default")

// Concentric segmented tabs: outer rounded-xl (12px) - p-1 (4px) = inner rounded-lg (8px)
export const tabsListVariants = cva(
  "group/tabs-list relative inline-flex w-fit max-w-full items-center justify-center text-muted-foreground group-data-horizontal/tabs:min-h-9 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col",
  {
    variants: {
      variant: {
        default: "rounded-xl bg-recessed p-1 ring-1 ring-hairline ring-inset",
        segment:
          "w-full rounded-xl bg-recessed p-1 ring-1 ring-hairline ring-inset",
        pill: "gap-1 rounded-full bg-recessed p-1 ring-1 ring-hairline ring-inset",
        line: "gap-1 rounded-none border-b border-hairline bg-transparent p-0 ring-0",
        underline:
          "w-full justify-start gap-1 rounded-none border-b border-hairline bg-transparent p-0 ring-0",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const isLineVariant = (variant: TabsVariant) =>
  variant === "line" || variant === "underline"

const tabStyles = (variant: TabsVariant) =>
  cn(
    "relative z-10 inline-flex min-h-7 shrink-0 cursor-pointer items-center justify-center gap-2 border-0 px-3 py-1 text-sm leading-5 font-medium whitespace-nowrap text-muted-foreground transition-colors duration-150 outline-none select-none",
    "hover:text-ink-strong data-active:text-ink-strong",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    "disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
    "has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
    "group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start",
    isLineVariant(variant)
      ? "rounded-none bg-transparent pb-2"
      : variant === "pill"
        ? "rounded-full"
        : "flex-1 rounded-lg"
  )

const indicatorStyles = (variant: TabsVariant, reduceMotion: boolean) =>
  cn(
    "pointer-events-none absolute top-0 left-0 z-0",
    reduceMotion
      ? "transition-none"
      : "transition-[transform,width,height] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
    isLineVariant(variant) && "bg-primary",
    variant === "pill" &&
      "rounded-full bg-card ring-1 ring-line ring-inset shadow-(--shadow-edge)",
    (variant === "default" || variant === "segment") &&
      "rounded-lg bg-card ring-1 ring-line ring-inset shadow-(--shadow-edge)"
  )

/**
 * SmoothUI Tabs adapted for Bangkit ERP (Kumo / Astryx / Bangkit Navy).
 * Whole-pixel 14px/20px line-box (zero clipped descenders), concentric 12px/8px radii,
 * smooth sliding active indicator, and full Base UI keyboard accessibility.
 */
const TabsRoot = ({
  className,
  orientation = "horizontal",
  value,
  defaultValue,
  onValueChange,
  ...props
}: TabsRootProps) => {
  const [uncontrolled, setUncontrolled] = useState(defaultValue)
  const current = value === undefined ? uncontrolled : value

  return (
    <TabsMeasureValueContext.Provider value={current}>
      <TabsPrimitive.Root
        className={cn(
          "group/tabs flex min-w-0 gap-2 data-horizontal:flex-col",
          className
        )}
        data-orientation={orientation}
        data-slot="tabs"
        defaultValue={defaultValue}
        onValueChange={(next, eventDetails) => {
          if (value === undefined) {
            setUncontrolled(next)
          }
          onValueChange?.(next, eventDetails)
        }}
        orientation={orientation}
        value={value}
        {...props}
      />
    </TabsMeasureValueContext.Provider>
  )
}

const TabsList = ({
  className,
  variant = "default",
  showIndicator = true,
  children,
  ...props
}: TabsListProps) => (
  <TabsVariantContext.Provider value={variant}>
    <TabsPrimitive.List
      className={cn(tabsListVariants({ variant }), className)}
      data-slot="tabs-list"
      data-variant={variant}
      {...props}
    >
      {children}
      {showIndicator ? <TabsIndicator /> : null}
    </TabsPrimitive.List>
  </TabsVariantContext.Provider>
)

const TabsTab = ({ className, ...props }: TabsTabProps) => {
  const variant = useContext(TabsVariantContext)
  return (
    <TabsPrimitive.Tab
      className={cn(tabStyles(variant), className)}
      data-slot="tabs-trigger"
      {...props}
    />
  )
}

const TabsPanel = ({
  className,
  animated = false,
  ...props
}: TabsPanelProps) => {
  const shouldReduceMotion = useHydrationSafeReducedMotion()
  return (
    <TabsPrimitive.Panel
      className={cn(
        "min-w-0 flex-1 text-sm leading-normal outline-none",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        "data-ending-style:hidden",
        animated &&
          (shouldReduceMotion
            ? "data-starting-style:opacity-0"
            : "transition-opacity duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] data-starting-style:opacity-0"),
        className
      )}
      data-slot="tabs-content"
      {...props}
    />
  )
}

const TabsIndicator = ({ className, style, ...props }: TabsIndicatorProps) => {
  const variant = useContext(TabsVariantContext)
  const shouldReduceMotion = useHydrationSafeReducedMotion()
  const { box, ref } = useActiveTabIndicatorBox()
  const measured = activeTabIndicatorStyle(variant, box)

  return (
    <TabsPrimitive.Indicator
      className={cn(indicatorStyles(variant, !!shouldReduceMotion), className)}
      data-slot="tabs-indicator"
      ref={ref}
      renderBeforeHydration
      style={composeIndicatorStyle(measured, style)}
      {...props}
    />
  )
}

export {
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsPanel as TabsContent,
  TabsRoot,
  TabsRoot as Tabs,
  TabsTab,
  TabsTab as TabsTrigger,
}

export default TabsRoot
