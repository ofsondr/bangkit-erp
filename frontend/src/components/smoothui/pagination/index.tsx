"use client"

import { cn } from "@/lib/utils"
import { motion } from "motion/react"
import { useCallback, useId, useMemo } from "react"
import { ChevronLeft, ChevronRight, MoreH } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { useHydrationSafeReducedMotion } from "@/components/smoothui/lib/hydration-motion"
import { spring } from "@/components/smoothui/lib/springs"

export interface PaginationProps {
  /** Additional CSS classes for the nav element. */
  className?: string
  /** Called when the user selects a different page. */
  onPageChange: (page: number) => void
  /** Current active page (1-indexed). */
  page: number
  /** Number of sibling pages to show on each side of current page. Defaults to 1. */
  siblings?: number
  /** Total number of pages. */
  totalPages: number
  /** Label for previous button (default Indonesian). */
  previousLabel?: string
  /** Label for next button (default Indonesian). */
  nextLabel?: string
}

const ELLIPSIS = "ellipsis" as const
type PageItem = number | typeof ELLIPSIS

const buildPageRange = (
  page: number,
  totalPages: number,
  siblings: number
): PageItem[] => {
  const totalSlots = siblings * 2 + 5

  if (totalPages <= totalSlots) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }

  const leftSibling = Math.max(page - siblings, 2)
  const rightSibling = Math.min(page + siblings, totalPages - 1)

  const showLeftEllipsis = leftSibling > 2
  const showRightEllipsis = rightSibling < totalPages - 1

  const items: PageItem[] = [1]

  if (showLeftEllipsis) {
    items.push(ELLIPSIS)
  } else {
    for (let i = 2; i < leftSibling; i++) {
      items.push(i)
    }
  }

  for (let i = leftSibling; i <= rightSibling; i++) {
    items.push(i)
  }

  if (showRightEllipsis) {
    items.push(ELLIPSIS)
  } else {
    for (let i = rightSibling + 1; i < totalPages; i++) {
      items.push(i)
    }
  }

  items.push(totalPages)

  return items
}

/**
 * SmoothUI Pagination adapted for Bangkit ERP (Kumo / Astryx / Bangkit Navy).
 * Sliding active page indicator in Bangkit Navy, Hugeicons navigation arrows,
 * whole-pixel leading-4/leading-5 line-boxes, tabular-nums, zero layout shift.
 */
export default function Pagination({
  page,
  totalPages,
  onPageChange,
  siblings = 1,
  previousLabel = "Sebelumnya",
  nextLabel = "Berikutnya",
  className,
}: PaginationProps) {
  const shouldReduceMotion = useHydrationSafeReducedMotion()
  const generatedId = useId()
  const layoutId = `pagination-active-${generatedId}`

  const pageItems = useMemo(
    () => buildPageRange(page, totalPages, siblings),
    [page, totalPages, siblings]
  )

  const handlePrev = useCallback(() => {
    if (page > 1) {
      onPageChange(page - 1)
    }
  }, [page, onPageChange])

  const handleNext = useCallback(() => {
    if (page < totalPages) {
      onPageChange(page + 1)
    }
  }, [page, totalPages, onPageChange])

  if (totalPages < 2) {
    return null
  }

  return (
    <nav
      aria-label="Navigasi halaman"
      className={cn("mx-auto flex w-full justify-center", className)}
      data-slot="pagination"
    >
      <ul
        className="flex min-w-0 flex-wrap items-center justify-center gap-1"
        data-slot="pagination-content"
      >
        <li data-slot="pagination-item">
          <Button
            aria-label="Ke halaman sebelumnya"
            disabled={page <= 1}
            onClick={handlePrev}
            size="sm"
            type="button"
            variant="ghost"
          >
            <ChevronLeft aria-hidden="true" data-icon="inline-start" />
            <span className="hidden sm:inline">{previousLabel}</span>
          </Button>
        </li>

        {pageItems.map((item, index) => {
          if (item === ELLIPSIS) {
            return (
              <li
                aria-hidden="true"
                className="flex size-8 items-center justify-center text-muted-foreground"
                data-slot="pagination-ellipsis"
                key={`ellipsis-${String(index)}`}
              >
                <MoreH aria-hidden="true" className="size-4" />
                <span className="sr-only">Halaman lainnya</span>
              </li>
            )
          }

          const isActive = item === page

          return (
            <li data-slot="pagination-item" key={item}>
              <Button
                aria-current={isActive ? "page" : undefined}
                aria-label={`Ke halaman ${String(item)}`}
                className={cn(
                  "relative min-w-8 px-2 text-xs leading-4 tabular-nums",
                  isActive
                    ? "text-primary-foreground hover:bg-transparent hover:text-primary-foreground active:bg-transparent"
                    : "text-muted-foreground hover:text-ink-strong"
                )}
                data-active={isActive ? "true" : undefined}
                data-slot="pagination-link"
                onClick={() => onPageChange(item)}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                {isActive && (
                  <motion.span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-sm bg-primary ring-1 ring-primary-ring ring-inset shadow-[inset_0_1px_0_0_rgb(255_255_255/0.14),var(--shadow-edge)]"
                    layout
                    layoutId={layoutId}
                    style={{ originY: "0px" }}
                    transition={
                      shouldReduceMotion ? { duration: 0 } : spring.moderate
                    }
                  />
                )}
                <span className="relative z-10 leading-4">{item}</span>
              </Button>
            </li>
          )
        })}

        <li data-slot="pagination-item">
          <Button
            aria-label="Ke halaman berikutnya"
            disabled={page >= totalPages}
            onClick={handleNext}
            size="sm"
            type="button"
            variant="ghost"
          >
            <span className="hidden sm:inline">{nextLabel}</span>
            <ChevronRight aria-hidden="true" data-icon="inline-end" />
          </Button>
        </li>
      </ul>
    </nav>
  )
}
