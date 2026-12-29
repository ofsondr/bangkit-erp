import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Archive, Download, Search, Upload, X } from "reicon-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { DataTable } from "@/components/layout/DataTable"
import {
  EmptyState,
  ErrorMessage,
  Pagination,
} from "@/components/layout/feedback"
import { InfoTooltip } from "@/components/layout/PageGuide"
import { downloadBlob, errorMessage, getData, postData } from "@/lib/api"
import { rupiah, tanggal } from "@/utils/format"
import type { List } from "@/features/p2p/queries"

type LegacyOrder = {
  id: number
  legacy_po_number: string
  vendor_name: string
  business_unit_name: string
  po_date: string | null
  total_amount: string | null
  status_note: string | null
}

const columns: ColumnDef<LegacyOrder>[] = [
  {
    accessorKey: "legacy_po_number",
    header: "Legacy PO number",
    cell: ({ row }) => (
      <span className="font-medium">{row.original.legacy_po_number}</span>
    ),
  },
  { accessorKey: "business_unit_name", header: "PT" },
  { accessorKey: "vendor_name", header: "Vendor" },
  {
    id: "date",
    header: "Date",
    cell: ({ row }) =>
      row.original.po_date ? tanggal(row.original.po_date) : "-",
  },
  {
    id: "total",
    header: () => <div className="text-right">Total</div>,
    cell: ({ row }) => (
      <div className="text-right font-medium tabular-nums">
        {row.original.total_amount ? rupiah(row.original.total_amount) : "-"}
      </div>
    ),
  },
  { accessorKey: "status_note", header: "Legacy status" },
]

export function ArchivePage() {
  const client = useQueryClient()
  const [draft, setDraft] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [importOpen, setImportOpen] = useState(false)
  const [csvFile, setCsvFile] = useState<File | null>(null)

  const query = useQuery({
    queryKey: ["legacy", search, page],
    queryFn: ({ signal }) =>
      getData<List<LegacyOrder>>("/legacy-purchase-orders", signal, {
        search,
        page,
      }),
  })

  const downloadTemplate = useMutation({
    mutationFn: () =>
      downloadBlob(
        "/legacy-purchase-orders/template",
        "legacy-po-import-template.csv"
      ),
    onError: (error) => toast.error(errorMessage(error)),
  })

  const importCsv = useMutation({
    mutationFn: () => {
      if (!csvFile) throw new Error("Select a CSV file to import.")
      const body = new FormData()
      body.set("file", csvFile)
      return postData<{ data: { imported: number; skipped: number } }>(
        "/legacy-purchase-orders/import",
        body
      )
    },
    onSuccess: async (result) => {
      const { imported, skipped } = result.data
      toast.success(
        `Imported ${imported} legacy PO(s)${skipped ? ` (${skipped} duplicates skipped)` : ""}`
      )
      setImportOpen(false)
      setCsvFile(null)
      await client.invalidateQueries({ queryKey: ["legacy"] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return (
    <>
      <ErrorMessage error={query.error ?? downloadTemplate.error} />
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle className="inline-flex items-center gap-1.5">
              Historical orders
              <InfoTooltip
                label="About archive search"
                text="Read-only records imported from the previous Excel/Macro workflow. Isolated from active PO sequences and AP Aging."
              />
            </CardTitle>
            <CardDescription>
              {query.data
                ? `${query.data.meta.total.toLocaleString("en-US")} archived documents`
                : "Purchase order archive"}
            </CardDescription>
          </div>
          <CardAction>
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                setSearch(draft.trim())
                setPage(1)
              }}
            >
              <InputGroup className="w-60">
                <InputGroupInput
                  type="search"
                  aria-label="Search legacy PO number or vendor"
                  maxLength={100}
                  placeholder="Legacy PO number or vendor…"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    type="submit"
                    size="icon-xs"
                    aria-label="Search"
                  >
                    <Search aria-hidden />
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDraft("")
                    setSearch("")
                    setPage(1)
                  }}
                >
                  <X aria-hidden data-icon="inline-start" />
                  Clear
                </Button>
              )}
            </form>
            <Button
              variant="outline"
              size="sm"
              disabled={downloadTemplate.isPending}
              onClick={() => downloadTemplate.mutate()}
            >
              {downloadTemplate.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Download aria-hidden data-icon="inline-start" />
              )}
              Template CSV
            </Button>
            <Button
              size="sm"
              onClick={() => {
                importCsv.reset()
                setCsvFile(null)
                setImportOpen(true)
              }}
            >
              <Upload aria-hidden data-icon="inline-start" />
              Import CSV
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={query.data?.data}
            columns={columns}
            loading={query.isPending}
          />
          {query.data?.data.length === 0 && (
            <EmptyState
              icon={Archive}
              title={search ? "No matching orders" : "No archived orders yet"}
              description={
                search
                  ? "Try another legacy PO number or vendor name."
                  : "Upload a CSV export from the previous Excel/Macro workflow to archive historical POs."
              }
              action={
                search ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setDraft("")
                      setSearch("")
                      setPage(1)
                    }}
                  >
                    Clear search
                  </Button>
                ) : (
                  <Button onClick={() => setImportOpen(true)}>
                    <Upload aria-hidden data-icon="inline-start" />
                    Import CSV
                  </Button>
                )
              }
            />
          )}
        </CardContent>
        {query.data && query.data.meta.last_page > 1 && (
          <CardFooter className="justify-end">
            <Pagination
              page={page}
              lastPage={query.data.meta.last_page}
              change={setPage}
            />
          </CardFooter>
        )}
      </Card>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Import legacy PO CSV</DialogTitle>
            <DialogDescription>
              Imports closed historical POs into the isolated archive table.
              Duplicate legacy PO numbers are skipped automatically.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              importCsv.mutate()
            }}
          >
            <Field>
              <FieldLabel>CSV file (max 5 MB, up to 1,000 rows)</FieldLabel>
              <Input
                required
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
              />
              <FieldDescription>
                Required columns: business_unit_name, legacy_po_number,
                vendor_name. Optional: po_date (YYYY-MM-DD), total_amount,
                status_note.
              </FieldDescription>
            </Field>
            <ErrorMessage error={importCsv.error} />
            <DialogFooter showCloseButton>
              <Button type="submit" disabled={importCsv.isPending || !csvFile}>
                {importCsv.isPending && <Spinner data-icon="inline-start" />}
                {importCsv.isPending ? "Importing…" : "Upload & import"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
