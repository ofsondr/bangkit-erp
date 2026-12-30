import type { ReactNode } from "react"
import { AlertCircle, type IconComponent } from "@/components/icons"
import SmoothPagination from "@/components/smoothui/pagination"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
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
    <SmoothPagination
      className="mx-0 w-auto justify-end"
      onPageChange={change}
      page={page}
      totalPages={lastPage}
    />
  )
}
