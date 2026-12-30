import { Skeleton } from "@/components/ui/skeleton"
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"

const empty: never[] = []
const skeletonWidths = ["w-3/4", "w-2/3", "w-5/6", "w-1/2", "w-3/5"]

export function DataTable<T extends { id: string | number }>({
  rows,
  columns,
  loading = false,
  compact = false,
  onRowClick,
}: {
  rows?: T[]
  columns: ColumnDef<T>[]
  loading?: boolean
  compact?: boolean
  onRowClick?: (row: T) => void
}) {
  // TanStack Table stores its instance in a ref and updates its options each render.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows ?? empty,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => String(row.id),
  })

  return (
    <Table aria-busy={loading} compact={compact}>
      <TableHeader compact={compact}>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id}>
            {group.headers.map((header) => (
              <TableHead
                
                scope="col"
                key={header.id}
              >
                {flexRender(
                  header.column.columnDef.header,
                  header.getContext()
                )}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {loading &&
          skeletonWidths.map((width, index) => (
            <TableRow key={index}>
              {columns.map((_, column) => (
                <TableCell
                  key={column}
                  className={compact ? "py-2" : undefined}
                >
                  <Skeleton
                    className={cn(
                      "h-5",
                      column === 0
                        ? width
                        : skeletonWidths[
                            (index + column) % skeletonWidths.length
                          ]
                    )}
                  />
                </TableCell>
              ))}
            </TableRow>
          ))}
        {table.getRowModel().rows.map((row) => (
          <TableRow
            key={row.id}
            tabIndex={onRowClick ? 0 : undefined}
            className={cn(
              onRowClick &&
                "cursor-pointer hover:bg-accent/55 focus-visible:bg-accent/55 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            )}
            onClick={
              onRowClick
                ? (event) => {
                    const target = event.target as HTMLElement
                    if (
                      target.closest(
                        "button, a, input, select, textarea, [role='dialog']"
                      )
                    )
                      return
                    onRowClick(row.original)
                  }
                : undefined
            }
            onKeyDown={
              onRowClick
                ? (event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      const target = event.target as HTMLElement
                      if (target.closest("button, a")) return
                      event.preventDefault()
                      onRowClick(row.original)
                    }
                  }
                : undefined
            }
          >
            {row.getVisibleCells().map((cell) => (
              <TableCell
                key={cell.id}
                className={compact ? "py-2" : undefined}
              >
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
