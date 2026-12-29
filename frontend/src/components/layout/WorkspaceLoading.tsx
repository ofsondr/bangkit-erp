import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

export function WorkspaceLoading({ label }: { label: string }) {
  return (
    <Card>
      <CardHeader>
        <span role="status" className="text-sm text-muted-foreground">
          {label}
        </span>
      </CardHeader>
      <CardContent className="grid gap-3">
        <Skeleton className="h-8 w-2/5" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
      </CardContent>
    </Card>
  )
}
