import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowUpRight, Check, ClipboardCheck } from "@/components/icons"
import { toast } from "sonner"
import { ErrorMessage } from "@/components/layout/feedback"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { getData, postData } from "@/lib/api"
import { rupiah, tanggal } from "@/utils/format"

type PendingApprovalRow = {
  id: number
  business_unit_id: number
  po_number: string
  order_date: string
  total_amount: string
  is_intercompany: boolean
  approval_count: number
  required_approvals: number
  business_unit_code: string
  business_unit_name: string
  vendor_name: string
  creator_name: string
}

export function PendingApprovalsWidget({
  onOpenOrder,
}: {
  onOpenOrder: (unitId: number, orderId: number) => void
}) {
  const client = useQueryClient()
  const query = useQuery({
    queryKey: ["pending-approvals"],
    queryFn: ({ signal }) =>
      getData<{ data: PendingApprovalRow[] }>(
        "/dashboard/pending-approvals",
        signal
      ),
  })

  const quickApprove = useMutation({
    mutationFn: (row: PendingApprovalRow) =>
      postData(
        `/purchase-orders/${row.id}/transition`,
        { action: "approve" },
        row.business_unit_id
      ),
    onSuccess: async (_, row) => {
      toast.success(`${row.po_number} disetujui`)
      await client.invalidateQueries({ queryKey: ["pending-approvals"] })
      await client.invalidateQueries({ queryKey: ["unit"] })
      await client.invalidateQueries({ queryKey: ["dashboard-summary"] })
      await client.invalidateQueries({ queryKey: ["notifications"] })
    },
  })

  if (query.isPending) {
    return (
      <Card aria-busy="true">
        <CardHeader>
          <CardTitle>Menunggu persetujuan Anda</CardTitle>
          <CardDescription>
            Memeriksa Purchase Order yang membutuhkan persetujuan…
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="surface-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex flex-col gap-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-56" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-8 w-20 rounded-sm" />
                <Skeleton className="h-8 w-20 rounded-sm" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    )
  }

  const rows = query.data?.data ?? []
  if (rows.length === 0) return null

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <ClipboardCheck aria-hidden className="size-4 text-primary" />
          <CardTitle>Menunggu persetujuan Anda</CardTitle>
          <Badge variant="warning">{rows.length}</Badge>
        </div>
        <CardDescription>
          Purchase Order yang membutuhkan persetujuan Anda.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ErrorMessage error={query.error ?? quickApprove.error} />
        {rows.map((row) => (
          <div
            key={row.id}
            className="surface-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{row.po_number}</span>
                <Badge variant="outline">{row.business_unit_code}</Badge>
                {row.is_intercompany && (
                  <Badge variant="intercompany">Intercompany</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {row.vendor_name} · {tanggal(row.order_date)} · oleh{" "}
                {row.creator_name} · Tahap {row.approval_count}/
                {row.required_approvals}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-sm font-semibold tabular-nums">
                {rupiah(row.total_amount)}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => onOpenOrder(row.business_unit_id, row.id)}
              >
                Tinjau
                <ArrowUpRight aria-hidden data-icon="inline-end" />
              </Button>
              <Button
                size="sm"
                loading={
                  quickApprove.isPending && quickApprove.variables?.id === row.id
                }
                disabled={quickApprove.isPending}
                onClick={() => quickApprove.mutate(row)}
              >
                <Check aria-hidden data-icon="inline-start" />
                Setujui
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
