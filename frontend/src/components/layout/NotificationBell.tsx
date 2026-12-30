import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Bell, CheckRead } from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { getData, postData } from "@/lib/api"
import { cn } from "@/lib/utils"
import { tanggalWaktu } from "@/utils/format"

export type ErpNotification = {
  id: number
  business_unit_id: number | null
  type: string
  title: string
  body: string
  entity_type: string | null
  entity_id: number | null
  read_at: string | null
  created_at: string
}

type NotificationsResponse = {
  data: ErpNotification[]
  unread_count: number
}

export function NotificationBell({
  onSelect,
}: {
  onSelect: (notification: ErpNotification) => void
}) {
  const [open, setOpen] = useState(false)
  const client = useQueryClient()

  const query = useQuery({
    queryKey: ["notifications"],
    queryFn: ({ signal }) =>
      getData<NotificationsResponse>("/notifications", signal),
    refetchInterval: 30_000,
  })

  const markRead = useMutation({
    mutationFn: (id: number) => postData(`/notifications/${id}/read`, {}),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["notifications"] })
    },
  })

  const markAll = useMutation({
    mutationFn: () => postData("/notifications/read-all", {}),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["notifications"] })
    },
  })

  const unread = query.data?.unread_count ?? 0
  const items = query.data?.data ?? []

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Notifikasi"
                  className="relative"
                />
              }
            />
          }
        >
          <Bell aria-hidden />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-xs leading-4 font-semibold text-destructive-foreground tabular-nums">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent>Notifikasi</TooltipContent>
      </Tooltip>

      <PopoverContent align="end" className="w-80 p-0 sm:w-96">
        <PopoverHeader className="flex-row items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <PopoverTitle className="font-heading text-sm leading-5 font-semibold text-ink-strong">
              Notifikasi
            </PopoverTitle>
            {unread > 0 && (
              <Badge variant="secondary">{unread} belum dibaca</Badge>
            )}
            {query.isFetching && !query.isPending && (
              <Spinner
                size="xs"
                label="Memperbarui notifikasi"
                className="text-muted-foreground"
              />
            )}
          </div>
          {unread > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              loading={markAll.isPending}
              onClick={() => markAll.mutate()}
            >
              <CheckRead aria-hidden data-icon="inline-start" />
              Tandai semua dibaca
            </Button>
          )}
        </PopoverHeader>
        <Separator />
        <div className="max-h-80 overflow-y-auto" aria-busy={query.isPending}>
          {query.isPending ? (
            <div className="flex flex-col divide-y divide-hairline">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="flex flex-col gap-2 px-4 py-3">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-3 w-24" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs leading-4 text-muted-foreground">
              Belum ada notifikasi.
            </p>
          ) : (
            <ul className="divide-y divide-hairline">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={cn(
                      "flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-tint/70",
                      !item.read_at && "bg-accent/35"
                    )}
                    onClick={() => {
                      if (!item.read_at) markRead.mutate(item.id)
                      setOpen(false)
                      onSelect(item)
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {item.title}
                      </span>
                      {!item.read_at && (
                        <span
                          aria-label="Belum dibaca"
                          className="size-2 shrink-0 rounded-full bg-primary"
                        />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{item.body}</p>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {tanggalWaktu(item.created_at)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
