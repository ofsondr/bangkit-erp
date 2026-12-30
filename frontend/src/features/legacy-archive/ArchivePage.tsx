import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Archive, Download, Search, Upload, X } from "@/components/icons"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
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
    header: "Nomor PO Lama",
    cell: ({ row }) => (
      <span className="font-medium">{row.original.legacy_po_number}</span>
    ),
  },
  {
    accessorKey: "business_unit_name",
    header: "PT",
    cell: ({ row }) => (
      <span className="block max-w-44 whitespace-normal">
        {row.original.business_unit_name || "-"}
      </span>
    ),
  },
  {
    accessorKey: "vendor_name",
    header: "Vendor",
    cell: ({ row }) => (
      <span className="block max-w-48 whitespace-normal">
        {row.original.vendor_name || "-"}
      </span>
    ),
  },
  {
    id: "date",
    header: "Tanggal",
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
  { accessorKey: "status_note", header: "Status Lama" },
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
      if (!csvFile) throw new Error("Pilih file CSV untuk diimpor.")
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
        `${imported} PO lama berhasil diimpor${skipped ? ` (${skipped} duplikat dilewati)` : ""}`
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
            <CardTitle className="inline-flex items-center gap-2">
              Riwayat PO lama
              <InfoTooltip
                label="Tentang pencarian arsip"
                text="Data baca-saja yang diimpor dari sistem Excel/Macro sebelumnya. Terpisah dari penomoran PO aktif dan AP Aging."
              />
            </CardTitle>
            <CardDescription>
              {query.data
                ? `${query.data.meta.total.toLocaleString("id-ID")} dokumen arsip`
                : "Arsip Purchase Order lama"}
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
                  aria-label="Cari nomor PO lama atau vendor"
                  maxLength={100}
                  placeholder="Nomor PO lama atau vendor…"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    type="submit"
                    size="icon-xs"
                    aria-label="Cari"
                  >
                    <Search aria-hidden />
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setDraft("")
                    setSearch("")
                    setPage(1)
                  }}
                >
                  <X aria-hidden data-icon="inline-start" />
                  Hapus
                </Button>
              )}
            </form>
            <Button
              variant="outline"
              loading={downloadTemplate.isPending}
              onClick={() => downloadTemplate.mutate()}
            >
              <Download aria-hidden data-icon="inline-start" />
              Templat CSV
            </Button>
            <Button
              onClick={() => {
                importCsv.reset()
                setCsvFile(null)
                setImportOpen(true)
              }}
            >
              <Upload aria-hidden data-icon="inline-start" />
              Impor CSV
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
              title={
                search
                  ? "Tidak ada PO lama yang cocok"
                  : "Belum ada arsip PO lama"
              }
              description={
                search
                  ? "Coba nomor PO lama atau nama vendor lain."
                  : "Unggah file CSV dari sistem Excel/Macro sebelumnya untuk mengarsipkan PO lama."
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
                    Hapus pencarian
                  </Button>
                ) : (
                  <Button onClick={() => setImportOpen(true)}>
                    <Upload aria-hidden data-icon="inline-start" />
                    Impor CSV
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
            <DialogTitle>Impor CSV PO lama</DialogTitle>
            <DialogDescription>
              Mengimpor PO lama yang sudah selesai ke tabel arsip terpisah.
              Nomor PO lama yang duplikat akan dilewati otomatis.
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
              <FieldLabel>File CSV (maks. 5 MB, hingga 1.000 baris)</FieldLabel>
              <Input
                required
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
              />
              <FieldDescription>
                Kolom wajib: business_unit_name, legacy_po_number, vendor_name.
                Opsional: po_date (YYYY-MM-DD), total_amount, status_note.
              </FieldDescription>
            </Field>
            <ErrorMessage error={importCsv.error} />
            <DialogFooter showCloseButton>
              <Button
                type="submit"
                loading={importCsv.isPending}
                disabled={!csvFile}
              >
                Unggah &amp; Impor
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
