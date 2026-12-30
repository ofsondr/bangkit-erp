import * as React from "react"

import { cn } from "@/lib/utils"

function Table({
  className,
  compact = false,
  ...props
}: React.ComponentProps<"table"> & { compact?: boolean }) {
  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto"
    >
      <table
        data-slot="table"
        data-compact={compact ? "" : undefined}
        className={cn(
          "isolate w-full caption-bottom text-sm leading-5 text-foreground",
          compact && "[&_th]:h-8 [&_th]:py-2 [&_td]:py-2",
          className
        )}
        {...props}
      />
    </div>
  )
}

function TableHeader({
  className,
  sticky = false,
  compact = false,
  ...props
}: React.ComponentProps<"thead"> & {
  sticky?: boolean
  compact?: boolean
}) {
  return (
    <thead
      data-slot="table-header"
      data-compact={compact ? "" : undefined}
      className={cn(
        "group/header bg-elevated [&_tr]:border-b [&_tr]:border-line",
        sticky && "[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-elevated",
        compact && "[&_th]:h-8 [&_th]:py-2",
        className
      )}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t border-line bg-elevated font-medium tabular-nums [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b border-hairline transition-colors duration-150 hover:bg-tint/70 has-aria-expanded:bg-tint/70 data-[state=selected]:bg-accent/70",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-10 px-3 text-left align-middle text-xs leading-4 font-semibold tracking-wide whitespace-nowrap text-muted-foreground uppercase first:pl-(--card-padding) last:pr-(--card-padding) [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-3 py-3 align-middle text-sm leading-5 whitespace-nowrap first:pl-(--card-padding) last:pr-(--card-padding) [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-xs leading-4 text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
