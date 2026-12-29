import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { CalendarCheck, Pen, Plus, Refresh, Search, X } from "reicon-react"
import { toast } from "sonner"
import { DataTable } from "@/components/layout/DataTable"
import { EmptyState, ErrorMessage } from "@/components/layout/feedback"
import { MetricCard } from "@/components/layout/MetricCard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { errorMessage, getData, postData, putData } from "@/lib/api"
import { cn } from "@/lib/utils"
import type { TermRow } from "./types"

export function TermsTab({ canWrite }: { canWrite: boolean }) {
  const client = useQueryClient()
  const [search, setSearch] = useState("")
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<TermRow | null>(null)
  const [form, setForm] = useState({ name: "", days: "30", description: "" })

  const query = useQuery({
    queryKey: ["admin", "payment-terms"],
    queryFn: ({ signal }) =>
      getData<{ data: TermRow[] }>("/admin/payment-terms", signal),
  })

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name.trim(),
        days: Number(form.days),
        description: form.description.trim() || null,
      }
      return editing
        ? putData(`/admin/payment-terms/${editing.id}`, body)
        : postData("/admin/payment-terms", body)
    },
    onSuccess: async () => {
      toast.success(
        editing
          ? "Termin pembayaran diperbarui"
          : "Termin pembayaran ditambahkan"
      )
      setOpen(false)
      await client.invalidateQueries({ queryKey: ["admin", "payment-terms"] })
      await client.invalidateQueries({
        predicate: ({ queryKey }) =>
          queryKey[0] === "master" || queryKey[2] === "master-data",
      })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const allRows = useMemo(() => query.data?.data ?? [], [query.data])

  const summary = useMemo(() => {
    const immediate = allRows.filter((r) => r.days === 0).length
    return {
      total: allRows.length,
      immediate,
      credit: allRows.length - immediate,
    }
  }, [allRows])

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return allRows
    return allRows.filter(
      (row) =>
        row.name.toLowerCase().includes(term) ||
        (row.description ?? "").toLowerCase().includes(term) ||
        String(row.days).includes(term)
    )
  }, [allRows, search])

  const columns: ColumnDef<TermRow>[] = [
    {
      accessorKey: "name",
      header: "Nama Termin",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
      accessorKey: "days",
      header: "Durasi",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <span className="tabular-nums">{row.original.days} hari</span>
          {row.original.days === 0 && (
            <Badge variant="success">Tunai / COD</Badge>
          )}
        </div>
      ),
    },
    {
      accessorKey: "description",
      header: "Keterangan",
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.description || "-"}
        </span>
      ),
    },
    ...(canWrite
      ? [
          {
            id: "actions",
            header: () => <div className="text-right">Aksi</div>,
            cell: ({ row }: { row: { original: TermRow } }) => (
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditing(row.original)
                    setForm({
                      name: row.original.name,
                      days: String(row.original.days),
                      description: row.original.description ?? "",
                    })
                    save.reset()
                    setOpen(true)
                  }}
                >
                  <Pen aria-hidden data-icon="inline-start" />
                  Ubah
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ]

  return (
    <div className="flex flex-col gap-5">
      <ErrorMessage error={query.error} />

      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard
          label="Total termin (TOP)"
          value={summary.total.toLocaleString("id-ID")}
        />
        <MetricCard
          label="Tunai / COD (0 hari)"
          value={summary.immediate.toLocaleString("id-ID")}
          tone="success"
        />
        <MetricCard
          label="Termin kredit (> 0 hari)"
          value={summary.credit.toLocaleString("id-ID")}
          tone="primary"
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Termin pembayaran (TOP)</CardTitle>
            <CardDescription>
              Menentukan tanggal jatuh tempo invoice otomatis. Termin 0 hari
              mengizinkan pembayaran Tunai/COD sebelum barang diterima.
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-52">
                <InputGroupInput
                  type="search"
                  aria-label="Cari termin pembayaran"
                  placeholder="Cari termin…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              {search.trim() && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSearch("")}
                >
                  <X aria-hidden data-icon="inline-start" />
                  Reset
                </Button>
              )}
              <Button
                size="icon"
                variant="outline"
                aria-label="Muat ulang termin pembayaran"
                disabled={query.isFetching}
                onClick={() => void query.refetch()}
              >
                <Refresh
                  aria-hidden
                  className={cn(query.isFetching && "animate-spin")}
                />
              </Button>
              {canWrite && (
                <Button
                  onClick={() => {
                    setEditing(null)
                    setForm({ name: "", days: "14", description: "" })
                    save.reset()
                    setOpen(true)
                  }}
                >
                  <Plus aria-hidden data-icon="inline-start" />
                  Tambah TOP
                </Button>
              )}
            </div>
          </CardAction>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={rows}
            columns={columns}
            loading={query.isPending}
          />
          {!query.isPending && rows.length === 0 && (
            <EmptyState
              icon={CalendarCheck}
              title={
                search.trim()
                  ? "Tidak ada termin yang cocok"
                  : "Belum ada termin pembayaran"
              }
              description={
                search.trim()
                  ? "Coba ubah kata kunci pencarian."
                  : "Tambahkan termin pembayaran untuk digunakan pada PO dan invoice."
              }
            />
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Ubah termin pembayaran" : "Tambah termin pembayaran"}
            </DialogTitle>
            <DialogDescription>
              Tentukan nama termin dan jumlah hari hingga jatuh tempo invoice.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              save.mutate()
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel>Nama termin</FieldLabel>
                <Input
                  required
                  maxLength={50}
                  placeholder="cth. Net 21"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel>Jumlah hari</FieldLabel>
                <Input
                  required
                  type="number"
                  min={0}
                  max={365}
                  value={form.days}
                  onChange={(e) => setForm({ ...form, days: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel>Keterangan</FieldLabel>
                <Input
                  maxLength={255}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                />
              </Field>
            </FieldGroup>
            <ErrorMessage error={save.error} />
            <DialogFooter showCloseButton>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Spinner data-icon="inline-start" />}
                {save.isPending ? "Menyimpan…" : "Simpan Termin"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
