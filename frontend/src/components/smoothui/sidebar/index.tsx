"use client"

import { cn } from "@/lib/utils"
import { type HTMLMotionProps, motion, useReducedMotion } from "motion/react"
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { SidebarLeft } from "@/components/icons"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useIsMobile } from "@/hooks/use-mobile"
import { spring } from "@/components/smoothui/lib/springs"
import {
  type UseFluidHoverReturn,
  useFluidHover,
  useRegisterFluidHoverItem,
} from "@/components/smoothui/lib/use-fluid-hover"
import { FluidHoverHighlight } from "../fluid-hover-highlight"

interface SidebarContextValue {
  collapsed: boolean
  setCollapsed: (collapsed: boolean) => void
  openMobile: boolean
  setOpenMobile: (open: boolean) => void
  isMobile: boolean
  toggle: () => void
}

interface FluidHoverListContextValue {
  claimIndex: () => number
  registerItem: UseFluidHoverReturn["registerItem"]
}

const SidebarContext = createContext<SidebarContextValue | null>(null)
const FluidHoverListContext = createContext<FluidHoverListContextValue | null>(
  null
)

export const useSidebar = () => {
  const ctx = useContext(SidebarContext)
  if (!ctx) {
    throw new Error("useSidebar must be used within SidebarProvider")
  }
  return ctx
}

export interface SidebarProviderProps extends ComponentProps<"div"> {
  children?: ReactNode
  /** Controlled collapsed state for desktop */
  collapsed?: boolean
  defaultCollapsed?: boolean
  onCollapsedChange?: (collapsed: boolean) => void
}

export interface SidebarProps extends ComponentProps<"aside"> {
  children?: ReactNode
}

export interface SidebarInsetProps extends ComponentProps<"div"> {
  children?: ReactNode
}

export interface SidebarHeaderProps extends ComponentProps<"div"> {
  children?: ReactNode
}

export interface SidebarContentProps extends ComponentProps<"div"> {
  children?: ReactNode
}

export interface SidebarFooterProps extends ComponentProps<"div"> {
  children?: ReactNode
}

export interface SidebarNavProps extends ComponentProps<"nav"> {
  children?: ReactNode
}

export interface SidebarGroupProps extends ComponentProps<"div"> {
  children?: ReactNode
}

export interface SidebarGroupLabelProps extends ComponentProps<"div"> {
  children?: ReactNode
  /** Hide hairline divider for the very first group when collapsed */
  first?: boolean
}

export interface SidebarMenuProps extends ComponentProps<"ul"> {
  children?: ReactNode
}

export interface SidebarMenuItemProps extends ComponentProps<"li"> {
  children?: ReactNode
}

export interface SidebarMenuButtonProps extends ComponentProps<"button"> {
  active?: boolean
  children?: ReactNode
  /** Leading icon (Hugeicons 16px) — required for collapsed icon-rail state */
  icon?: ReactNode
  /** Tooltip label shown on the right when desktop rail is collapsed */
  tooltip?: string
}

export interface SidebarLabelProps extends ComponentProps<"span"> {
  children?: ReactNode
}

export interface SidebarTriggerProps
  extends Omit<ComponentProps<typeof Button>, "children"> {
  children?: ReactNode
}

/** Label fade duration; aligned with spring.moderate (160ms). */
const LABEL_FADE_MS = 160
/** Bangkit ERP Design System locked sidebar widths (17rem / 4rem / 18rem). */
const EXPANDED_WIDTH = 272
const COLLAPSED_WIDTH = 64
const SIDEBAR_COOKIE_NAME = "sidebar_state"
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7
const SIDEBAR_KEYBOARD_SHORTCUT = "b"

function readCollapsedFromCookie(fallback: boolean): boolean {
  if (typeof document === "undefined") {
    return fallback
  }
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${SIDEBAR_COOKIE_NAME}=`))
  if (!match) {
    return fallback
  }
  const value = match.split("=")[1]
  if (value === "false") {
    return true
  }
  if (value === "true") {
    return false
  }
  return fallback
}

export const SidebarProvider = ({
  children,
  className,
  collapsed: collapsedProp,
  defaultCollapsed = false,
  onCollapsedChange,
  ...props
}: SidebarProviderProps) => {
  const isMobile = useIsMobile()
  const [openMobile, setOpenMobile] = useState(false)
  const [uncontrolled, setUncontrolled] = useState(() =>
    readCollapsedFromCookie(defaultCollapsed)
  )
  const isControlled = collapsedProp !== undefined
  const collapsed = isControlled ? collapsedProp : uncontrolled

  const setCollapsed = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolled(next)
      }
      onCollapsedChange?.(next)
      if (typeof document !== "undefined") {
        document.cookie = `${SIDEBAR_COOKIE_NAME}=${!next}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`
      }
    },
    [isControlled, onCollapsedChange]
  )

  const toggle = useCallback(() => {
    if (isMobile) {
      setOpenMobile((open) => !open)
    } else {
      setCollapsed(!collapsed)
    }
  }, [isMobile, collapsed, setCollapsed])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() === SIDEBAR_KEYBOARD_SHORTCUT &&
        (event.metaKey || event.ctrlKey)
      ) {
        event.preventDefault()
        toggle()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [toggle])

  const value = useMemo<SidebarContextValue>(
    () => ({
      collapsed,
      setCollapsed,
      openMobile,
      setOpenMobile,
      isMobile,
      toggle,
    }),
    [collapsed, setCollapsed, openMobile, isMobile, toggle]
  )

  return (
    <SidebarContext.Provider value={value}>
      <div
        className={cn("flex min-h-svh w-full bg-background", className)}
        data-sidebar-state={collapsed ? "collapsed" : "expanded"}
        data-slot="sidebar-wrapper"
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  )
}

/**
 * SmoothUI Sidebar adapted for Bangkit ERP (Kumo / Astryx discipline).
 * Desktop renders a critically damped spring icon-rail (`272px` <-> `64px`);
 * mobile (`< 768px`) renders a clean left Sheet drawer (`18rem`) always expanded.
 */
export function Sidebar({ children, className, ...props }: SidebarProps) {
  const ctx = useSidebar()
  const { collapsed, isMobile, openMobile, setOpenMobile } = ctx
  const shouldReduceMotion = useReducedMotion()

  const mobileContextValue = useMemo<SidebarContextValue>(
    () => ({
      ...ctx,
      collapsed: false,
    }),
    [ctx]
  )

  if (isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile}>
        <SheetContent
          side="left"
          className="w-[18rem] max-w-[85vw] gap-0 border-0 bg-sidebar p-0 text-sidebar-foreground ring-1 ring-sidebar-border"
          data-mobile="true"
          data-slot="sidebar"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Navigasi Bangkit ERP</SheetTitle>
            <SheetDescription>Menu navigasi utama ruang kerja.</SheetDescription>
          </SheetHeader>
          <SidebarContext.Provider value={mobileContextValue}>
            <div className="flex h-full w-full flex-col overflow-hidden">
              {children}
            </div>
          </SidebarContext.Provider>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <motion.aside
      animate={{
        width: collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH,
      }}
      aria-label="Navigasi utama"
      className={cn(
        "group/sidebar sticky top-0 z-20 flex h-svh shrink-0 flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
        className
      )}
      data-collapsed={collapsed ? "true" : undefined}
      data-slot="sidebar"
      data-state={collapsed ? "collapsed" : "expanded"}
      initial={false}
      transition={shouldReduceMotion ? { duration: 0 } : spring.moderate}
      {...(props as Omit<HTMLMotionProps<"aside">, "ref">)}
    >
      {children}
    </motion.aside>
  )
}

export default Sidebar

export const SidebarInset = ({
  children,
  className,
  ...props
}: SidebarInsetProps) => (
  <div
    className={cn(
      "relative flex min-h-svh min-w-0 flex-1 flex-col bg-background",
      className
    )}
    data-slot="sidebar-inset"
    {...props}
  >
    {children}
  </div>
)

export const SidebarHeader = ({
  children,
  className,
  ...props
}: SidebarHeaderProps) => {
  const { isMobile } = useSidebar()

  return (
    <div
      className={cn(
        // px-4 (16px) pins BrandMark (32px) center at exact 32px = COLLAPSED_WIDTH / 2
        "flex h-16 shrink-0 items-center overflow-hidden border-b border-sidebar-border px-4",
        isMobile && "pr-12",
        className
      )}
      data-slot="sidebar-header"
      {...props}
    >
      {children}
    </div>
  )
}

export const SidebarContent = ({
  children,
  className,
  ...props
}: SidebarContentProps) => (
  <div
    className={cn(
      // px-3 (12px) + button px-3 (12px) pins 16px Hugeicons center at exact 32px
      // py-3 (12px) matches SidebarFooter padding and aligns top rhythm cleanly
      "no-scrollbar flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-3 py-3",
      className
    )}
    data-slot="sidebar-content"
    {...props}
  >
    {children}
  </div>
)

export const SidebarFooter = ({
  children,
  className,
  ...props
}: SidebarFooterProps) => (
  <div
    className={cn(
      "mt-auto flex shrink-0 flex-col gap-1 border-t border-sidebar-border px-3 py-3",
      className
    )}
    data-slot="sidebar-footer"
    {...props}
  >
    {children}
  </div>
)

/**
 * Shared Fluid Functionalism hover container spanning all grouped menus
 * so the highlight glides continuously across groups without blinking.
 */
export const SidebarNav = ({
  children,
  className,
  ...props
}: SidebarNavProps) => {
  const { collapsed } = useSidebar()
  const containerRef = useRef<HTMLElement>(null)
  const hover = useFluidHover(containerRef as RefObject<HTMLElement | null>, {
    gapClick: false,
  })
  const { remeasure, setActiveIndex } = hover
  const nextIndexRef = useRef(0)

  const claimIndex = useCallback(() => {
    const index = nextIndexRef.current
    nextIndexRef.current += 1
    return index
  }, [])

  useEffect(() => {
    setActiveIndex(null)
    const timer = setTimeout(() => remeasure(), LABEL_FADE_MS + 50)
    return () => clearTimeout(timer)
  }, [collapsed, remeasure, setActiveIndex])

  const listCtx = useMemo(
    () => ({
      claimIndex,
      registerItem: hover.registerItem,
    }),
    [claimIndex, hover.registerItem]
  )

  return (
    <FluidHoverListContext.Provider value={listCtx}>
      <nav
        className={cn("relative flex flex-col", className)}
        data-slot="sidebar-nav"
        ref={containerRef}
        {...hover.handlers}
        {...props}
      >
        <FluidHoverHighlight
          className="z-0 rounded-lg bg-sidebar-accent"
          hover={hover}
        />
        {children}
      </nav>
    </FluidHoverListContext.Provider>
  )
}

export const SidebarGroup = ({
  children,
  className,
  ...props
}: SidebarGroupProps) => (
  <div
    className={cn("flex flex-col", className)}
    data-slot="sidebar-group"
    {...props}
  >
    {children}
  </div>
)

export const SidebarGroupLabel = ({
  children,
  className,
  first = false,
  ...props
}: SidebarGroupLabelProps) => {
  const { collapsed, isMobile } = useSidebar()
  const shouldReduceMotion = useReducedMotion()
  const transition = shouldReduceMotion ? { duration: 0 } : spring.moderate

  return (
    <motion.div
      animate={
        collapsed
          ? {
              height: first ? 0 : 17,
              marginTop: 0,
              marginBottom: 0,
            }
          : {
              height: 20,
              marginTop: first ? 0 : 16,
              marginBottom: 4,
            }
      }
      className={cn(
        "relative flex shrink-0 items-center overflow-hidden select-none",
        className
      )}
      data-slot="sidebar-group-label"
      initial={false}
      transition={transition}
      {...(props as Omit<HTMLMotionProps<"div">, "ref">)}
    >
      <span
        aria-hidden={collapsed || undefined}
        className={cn(
          "block px-3 text-xs leading-4 font-semibold tracking-wide whitespace-nowrap text-sidebar-muted-foreground uppercase",
          isMobile ? "min-w-0 flex-1 truncate" : "w-60 shrink-0 truncate",
          !shouldReduceMotion &&
            "transition-opacity duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
          collapsed && "pointer-events-none opacity-0"
        )}
      >
        {children}
      </span>
      {collapsed ? <span className="sr-only">{children}</span> : null}
      {!first ? (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-2 top-1/2 h-px -translate-y-1/2 bg-sidebar-border",
            !shouldReduceMotion &&
              "transition-opacity duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
            collapsed ? "opacity-100" : "opacity-0"
          )}
          data-slot="sidebar-group-divider"
        />
      ) : null}
    </motion.div>
  )
}

/**
 * Menu list. Uses the enclosing `SidebarNav` fluid-hover context when present,
 * or creates its own fluid-hover highlight when rendered standalone.
 */
export const SidebarMenu = ({
  children,
  className,
  ...props
}: SidebarMenuProps) => {
  const parentList = useContext(FluidHoverListContext)

  if (parentList) {
    return (
      <ul
        className={cn("flex flex-col gap-1", className)}
        data-slot="sidebar-menu"
        {...props}
      >
        {children}
      </ul>
    )
  }

  return (
    <StandaloneSidebarMenu className={className} {...props}>
      {children}
    </StandaloneSidebarMenu>
  )
}

function StandaloneSidebarMenu({
  children,
  className,
  ...props
}: SidebarMenuProps) {
  const { collapsed } = useSidebar()
  const containerRef = useRef<HTMLUListElement>(null)
  const hover = useFluidHover(containerRef as RefObject<HTMLElement | null>, {
    gapClick: false,
  })
  const { remeasure, setActiveIndex } = hover
  const nextIndexRef = useRef(0)

  const claimIndex = useCallback(() => {
    const index = nextIndexRef.current
    nextIndexRef.current += 1
    return index
  }, [])

  useEffect(() => {
    setActiveIndex(null)
    const timer = setTimeout(() => remeasure(), LABEL_FADE_MS + 50)
    return () => clearTimeout(timer)
  }, [collapsed, remeasure, setActiveIndex])

  const listCtx = useMemo(
    () => ({
      claimIndex,
      registerItem: hover.registerItem,
    }),
    [claimIndex, hover.registerItem]
  )

  return (
    <FluidHoverListContext.Provider value={listCtx}>
      <ul
        className={cn("relative flex flex-col gap-1", className)}
        data-slot="sidebar-menu"
        ref={containerRef}
        {...hover.handlers}
        {...props}
      >
        <FluidHoverHighlight
          className="z-0 rounded-lg bg-sidebar-accent"
          hover={hover}
        />
        {children}
      </ul>
    </FluidHoverListContext.Provider>
  )
}

export const SidebarMenuItem = ({
  children,
  className,
  ...props
}: SidebarMenuItemProps) => {
  const list = useContext(FluidHoverListContext)
  const itemRef = useRef<HTMLLIElement>(null)
  const [index] = useState(() => list?.claimIndex() ?? 0)

  useRegisterFluidHoverItem(
    list?.registerItem,
    list ? index : undefined,
    itemRef
  )

  return (
    <li
      className={cn("relative z-10 list-none", className)}
      data-slot="sidebar-menu-item"
      ref={itemRef}
      {...props}
    >
      {children}
    </li>
  )
}

/**
 * Fixed-width non-reflowing label that fades smoothly with the rail width,
 * preventing mid-transition ellipsis flicker, wrapping, or horizontal text jump.
 */
export const SidebarLabel = ({
  children,
  className,
  ...props
}: SidebarLabelProps) => {
  const { collapsed, isMobile } = useSidebar()
  const shouldReduceMotion = useReducedMotion()

  return (
    <span
      aria-hidden={collapsed || undefined}
      className={cn(
        "block leading-5 whitespace-nowrap",
        isMobile ? "min-w-0 flex-1 truncate" : "w-48 shrink-0 truncate",
        !shouldReduceMotion &&
          "transition-opacity duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]",
        collapsed && "pointer-events-none opacity-0",
        className
      )}
      data-slot="sidebar-label"
      {...props}
    >
      {children}
    </span>
  )
}

export const SidebarMenuButton = ({
  "aria-label": ariaLabel,
  active = false,
  children,
  className,
  icon,
  tooltip,
  ...props
}: SidebarMenuButtonProps) => {
  const { collapsed, isMobile } = useSidebar()
  const textLabel =
    typeof children === "string" || typeof children === "number"
      ? String(children)
      : undefined
  const resolvedTooltip = tooltip ?? textLabel

  const buttonClasses = cn(
    // Constant px-3 (12px) keeps 16px Hugeicons locked on exact 32px optical axis
    // in both expanded (272px) and collapsed (64px) states with zero horizontal shift.
    "group/menu-btn relative flex h-9 w-full items-center gap-3 overflow-hidden rounded-lg px-3 text-left text-(length:--text-nav) leading-5 font-medium whitespace-nowrap outline-none transition-colors duration-150 select-none",
    "focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset",
    active
      ? "bg-sidebar-primary text-sidebar-primary-foreground ring-1 ring-primary-ring/25 ring-inset shadow-[inset_0_1px_0_0_rgb(255_255_255/0.14),var(--shadow-edge)] active:bg-primary-active dark:ring-white/10"
      : "text-sidebar-foreground/85 hover:text-sidebar-accent-foreground active:bg-sidebar-accent/80",
    className
  )

  const content = (
    <>
      {icon ? (
        <span
          aria-hidden="true"
          className={cn(
            "inline-flex size-4 shrink-0 items-center justify-center transition-colors duration-150 [&>svg]:size-4 [&>svg]:shrink-0",
            active
              ? "text-sidebar-primary-foreground"
              : "text-sidebar-muted-foreground group-hover/menu-btn:text-sidebar-accent-foreground"
          )}
          data-slot="sidebar-menu-icon"
        >
          {icon}
        </span>
      ) : null}
      {children === null || children === undefined ? null : (
        <SidebarLabel>{children}</SidebarLabel>
      )}
    </>
  )

  const buttonProps = {
    "aria-current": active ? ("page" as const) : undefined,
    "aria-label": ariaLabel ?? (collapsed ? textLabel : undefined),
    className: buttonClasses,
    "data-active": active ? "true" : undefined,
    "data-slot": "sidebar-menu-button",
    type: "button" as const,
    ...props,
  }

  if (collapsed && !isMobile && resolvedTooltip) {
    return (
      <Tooltip>
        <TooltipTrigger render={<button {...buttonProps} />}>
          {content}
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={10}>
          {resolvedTooltip}
        </TooltipContent>
      </Tooltip>
    )
  }

  return <button {...buttonProps}>{content}</button>
}

export const SidebarTrigger = ({
  "aria-label": ariaLabel,
  children,
  className,
  onClick,
  ...props
}: SidebarTriggerProps) => {
  const { collapsed, isMobile, openMobile, toggle } = useSidebar()
  const expanded = isMobile ? openMobile : !collapsed

  return (
    <Button
      aria-expanded={expanded}
      aria-label={
        ariaLabel ?? (expanded ? "Tutup navigasi" : "Buka navigasi")
      }
      className={cn("shrink-0", className)}
      data-slot="sidebar-trigger"
      onClick={(event) => {
        toggle()
        onClick?.(event)
      }}
      size="icon"
      type="button"
      variant="ghost"
      {...props}
    >
      {children ?? <SidebarLeft aria-hidden="true" />}
    </Button>
  )
}