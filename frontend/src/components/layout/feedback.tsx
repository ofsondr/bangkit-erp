import type { ReactNode } from "react"
import { AlertCircle, type IconComponent } from "@/components/icons"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Pagination as PaginationRoot,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { errorMessage } from "@/lib/api"

export function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null
  return (
    <Alert variant="destructive">
      <AlertCircle aria-hidden />
      <AlertDescription>{errorMessage(error)}</AlertDescription>
    </Alert>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: IconComponent
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <Empty className="py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden />
        </EmptyMedia>
        <EmptyTitle className="text-base">{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  )
}

export function Pagination({
  page,
  lastPage,
  change,
}: {
  page: number
  lastPage: number
  change: (page: number) => void
}) {
  if (lastPage < 2) return null

  return (
    <PaginationRoot className="mx-0 w-auto justify-end">
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            href="#prev"
            text="Sebelumnya"
            aria-label="Halaman sebelumnya"
            aria-disabled={page <= 1}
            className={page <= 1 ? "pointer-events-none opacity-50" : undefined}
            onClick={(event) => {
              event.preventDefault()
              if (page > 1) change(page - 1)
            }}
          />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink
            href="#current"
            isActive
            size="default"
            onClick={(event) => event.preventDefault()}
            className="pointer-events-none tabular-nums"
          >
            {page} / {lastPage}
          </PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationNext
            href="#next"
            text="Berikutnya"
            aria-label="Halaman berikutnya"
            aria-disabled={page >= lastPage}
            className={
              page >= lastPage ? "pointer-events-none opacity-50" : undefined
            }
            onClick={(event) => {
              event.preventDefault()
              if (page < lastPage) change(page + 1)
            }}
          />
        </PaginationItem>
      </PaginationContent>
    </PaginationRoot>
  )
}
