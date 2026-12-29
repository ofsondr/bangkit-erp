import { ConfirmAction } from "@/components/layout/ConfirmAction"
import { ErrorMessage } from "@/components/layout/feedback"
import { StatusBadge } from "@/components/layout/StatusBadge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { hasFullAccess, type Role } from "@/lib/session"
import { tanggal, unitLabel } from "@/utils/format"
import { type PurchaseRequestDetail, useSave } from "./queries"

export function RequestDetail({
  unit,
  request,
  role,
}: {
  unit: number
  request: PurchaseRequestDetail
  role: Role
}) {
  const save = useSave(unit)
  const canCreate = role === "ADMIN_UNIT" || hasFullAccess(role)
  const canApprove = role === "APPROVER" || hasFullAccess(role)
  const actions =
    request.status === "DRAFT" && canCreate
      ? [["submit", "Submit"]]
      : request.status === "SUBMITTED" && canApprove
        ? [
            ["approve", "Approve"],
            ["reject", "Reject"],
          ]
        : []

  return (
    <div className="flex flex-col gap-4">
      <ErrorMessage error={save.error} />
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>{request.pr_number}</CardTitle>
            <StatusBadge status={request.status} />
          </div>
          <CardDescription>
            Requested on {tanggal(request.request_date)}
            {request.requester_name ? ` by ${request.requester_name}` : ""}
          </CardDescription>
        </CardHeader>
        {request.notes && (
          <CardContent>
            <p className="text-xs font-medium text-muted-foreground">Notes</p>
            <p className="mt-1 text-sm whitespace-pre-line">{request.notes}</p>
          </CardContent>
        )}
        <CardContent flush>
          <Table>
            <TableHeader className="bg-muted/65">
              <TableRow>
                <TableHead>SKU</TableHead>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {request.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {item.sku}
                  </TableCell>
                  <TableCell className="font-medium">
                    {item.item_name}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.qty} {unitLabel(item.uom)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {item.notes ?? "-"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
        {actions.length > 0 && (
          <CardFooter className="justify-end gap-2">
            {actions.map(([action, label]) => {
              const transition = {
                path: `/purchase-requests/${request.id}/transition`,
                body: { action },
              }
              if (action === "reject") {
                return (
                  <ConfirmAction
                    key={action}
                    label={label}
                    title="Reject purchase request?"
                    description={`${request.pr_number} will be marked as rejected.`}
                    disabled={save.isPending}
                    onConfirm={() => save.mutateAsync(transition)}
                  />
                )
              }
              return (
                <Button
                  key={action}
                  disabled={save.isPending}
                  onClick={() => save.mutate(transition)}
                >
                  {save.isPending && <Spinner data-icon="inline-start" />}
                  {label}
                </Button>
              )
            })}
          </CardFooter>
        )}
      </Card>
    </div>
  )
}
