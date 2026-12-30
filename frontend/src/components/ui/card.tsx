import * as React from "react"
import { cn } from "@/lib/utils"

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "min-w-0 overflow-hidden rounded-xl border-0 bg-card text-sm leading-normal text-card-foreground ring-1 ring-line shadow-(--shadow-edge) [--card-padding:--spacing(4)] sm:[--card-padding:--spacing(6)] print:shadow-none print:ring-0",
        className
      )}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "flex min-w-0 flex-col gap-1 border-b border-hairline bg-elevated/60 px-(--card-padding) py-4 has-data-[slot=card-action]:flex-row has-data-[slot=card-action]:flex-wrap has-data-[slot=card-action]:items-center has-data-[slot=card-action]:justify-between has-data-[slot=card-action]:gap-x-6 has-data-[slot=card-action]:gap-y-3 has-data-[slot=card-action]:[&>:first-child:not([data-slot=card-action])]:min-w-60 has-data-[slot=card-action]:[&>:first-child:not([data-slot=card-action])]:flex-1",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      data-slot="card-title"
      className={cn(
        "font-heading text-base leading-snug font-semibold tracking-tight text-ink-strong",
        className
      )}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm leading-5 text-muted-foreground", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "flex min-w-0 max-w-full flex-wrap items-center gap-2",
        className
      )}
      {...props}
    />
  )
}

function CardContent({
  className,
  flush = false,
  ...props
}: React.ComponentProps<"div"> & { flush?: boolean }) {
  return (
    <div
      data-slot="card-content"
      className={cn(
        "min-w-0",
        !flush && "px-(--card-padding) py-(--card-padding)",
        className
      )}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex flex-wrap items-center gap-3 border-t border-hairline bg-elevated px-(--card-padding) py-4",
        className
      )}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}