import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Building2, Pen, Refresh } from "@/components/icons"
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
import { Textarea } from "@/components/ui/textarea"
import { errorMessage, getData, postData } from "@/lib/api"
import { cn } from "@/lib/utils"
import { formatCodeLabel } from "@/utils/format"
import { TaxFieldsSection, TaxInfoSummary } from "./MasterDataFields"
import { TAX_INHERIT_VALUE, type UnitRow } from "./types"

const unitTypeLabels: Record<string, string> = {
  FARM: "Farm / Peternakan",
  RPA: "RPA / Pemotongan",
  DISTRIBUTION: "Distribusi",
}

const seqResetPeriodLabels: Record<string, string> = {
  MONTHLY: "Bulanan",
  YEARLY: "Tahunan",
}

export function UnitsTab({ canWrite }: { canWrite: boolean }) {
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<UnitRow | null>(null)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [form, setForm] = useState({
    name: "",
    npwp: "",
    is_pkp: true,
    default_tax_code: TAX_INHERIT_VALUE,
    address: "",
    bank_name: "",
    bank_account_no: "",
    bank_account_name: "",
    po_approval_steps: "1",
    is_active: true,
  })

  const query = useQuery({
    queryKey: ["admin", "business-units"],
    queryFn: ({ signal }) =>
      getData<{ data: UnitRow[] }>("/admin/business-units", signal),
  })

  const save = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error("Belum ada unit bisnis yang dipilih")
      const body = new FormData()
      body.set("name", form.name.trim())
      body.set("npwp", form.npwp.trim())
      body.set("is_pkp", form.is_pkp ? "1" : "0")
      body.set(
        "default_tax_code",
        form.default_tax_code === TAX_INHERIT_VALUE
          ? ""
          : form.default_tax_code
      )
      body.set("address", form.address.trim())
      body.set("bank_name", form.bank_name.trim())
      body.set("bank_account_no", form.bank_account_no.trim())
      body.set("bank_account_name", form.bank_account_name.trim())
      body.set("po_approval_steps", form.po_approval_steps)
      body.set("is_active", form.is_active ? "1" : "0")
      if (logoFile) body.set("logo", logoFile)
      return postData(`/admin/business-units/${editing.id}`, body)
    },
    onSuccess: async () => {
      toast.success("Profil unit bisnis & info pajak diperbarui")
      setOpen(false)
      await client.invalidateQueries({ queryKey: ["admin", "business-units"] })
      await client.invalidateQueries({ queryKey: ["admin", "vendors"] })
      await client.invalidateQueries({ queryKey: ["admin", "customers"] })
      await client.invalidateQueries({ queryKey: ["session"] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const allRows = useMemo(() => query.data?.data ?? [], [query.data])

  const summary = useMemo(() => {
    return {
      total: allRows.length,
      pkp: allRows.filter((u) => u.is_pkp).length,
      active: allRows.filter((u) => u.is_active).length,
    }
  }, [allRows])

  const columns: ColumnDef<UnitRow>[] = [
    {
      accessorKey: "code",
      header: "Kode",
      cell: ({ row }) => (
        <span className="tabular-nums text-xs font-semibold">
          {row.original.code}
        </span>
      ),
    },
    {
      accessorKey: "name",
      header: "Entitas PT",
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            <Badge variant="intercompany">Internal Grup</Badge>
          </div>
          {row.original.address && (
            <span className="max-w-72 truncate text-xs text-muted-foreground">
              {row.original.address.replace(/\n/g, ", ")}
            </span>
          )}
        </div>
      ),
    },
    {
      id: "tax",
      header: "Informasi PPN",
      cell: ({ row }) => (
        <TaxInfoSummary
          npwp={row.original.npwp}
          isPkp={row.original.is_pkp}
          defaultTaxCode={row.original.default_tax_code}
        />
      ),
    },
    {
      accessorKey: "type",
      header: "Tipe Unit",
      cell: ({ row }) => (
        <Badge variant="secondary">
          {unitTypeLabels[row.original.type] ??
            formatCodeLabel(row.original.type)}
        </Badge>
      ),
    },
    {
      id: "format",
      header: "Penomoran PO",
      cell: ({ row }) => (
        <div className="flex flex-col text-xs">
          <span className="tabular-nums">{row.original.po_number_format}</span>
          <span className="text-muted-foreground">
            Reset:{" "}
            {seqResetPeriodLabels[row.original.seq_reset_period] ??
              formatCodeLabel(row.original.seq_reset_period)}{" "}
            · {row.original.po_approval_steps} tahap persetujuan
          </span>
        </div>
      ),
    },
    ...(canWrite
      ? [
          {
            id: "actions",
            header: () => <div className="text-right">Aksi</div>,
            cell: ({ row }: { row: { original: UnitRow } }) => (
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditing(row.original)
                    setLogoFile(null)
                    setForm({
                      name: row.original.name,
                      npwp: row.original.npwp ?? "",
                      is_pkp: Boolean(row.original.is_pkp),
                      default_tax_code:
                        row.original.default_tax_code ?? TAX_INHERIT_VALUE,
                      address: row.original.address ?? "",
                      bank_name: row.original.bank_info?.bank ?? "",
                      bank_account_no: row.original.bank_info?.account_no ?? "",
                      bank_account_name:
                        row.original.bank_info?.account_name ?? "",
                      po_approval_steps: String(row.original.po_approval_steps),
                      is_active: Boolean(row.original.is_active),
                    })
                    save.reset()
                    setOpen(true)
                  }}
                >
                  <Pen aria-hidden data-icon="inline-start" />
                  Ubah Profil
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ]

  return (
    <div className="flex flex-col gap-6">
      <ErrorMessage error={query.error} />

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard
          loading={query.isPending}
          label="Total entitas PT"
          value={summary.total.toLocaleString("id-ID")}
        />
        <MetricCard
          loading={query.isPending}
          label="Entitas berstatus PKP"
          value={summary.pkp.toLocaleString("id-ID")}
          tone="success"
        />
        <MetricCard
          loading={query.isPending}
          label="Unit bisnis aktif"
          value={summary.active.toLocaleString("id-ID")}
          tone="primary"
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Profil legal unit bisnis</CardTitle>
            <CardDescription>
              Kop surat, NPWP, status PKP, kode PPN default, rekening bank,
              logo, dan tahap persetujuan PO. Perubahan profil ikut
              menyinkronkan vendor dan pelanggan internal terkait.
            </CardDescription>
          </div>
          <CardAction>
            <Button
              size="icon"
              variant="outline"
              aria-label="Muat ulang daftar unit bisnis"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              <Refresh
                aria-hidden
                className={cn(query.isFetching && "animate-spin")}
              />
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={allRows}
            columns={columns}
            loading={query.isPending}
          />
          {!query.isPending && allRows.length === 0 && (
            <EmptyState icon={Building2} title="Belum ada unit bisnis" />
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Ubah profil {editing?.code}</DialogTitle>
            <DialogDescription>
              Memperbarui detail kop surat, profil pajak PPN, serta data vendor
              dan pelanggan internal yang terhubung ke PT ini.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              save.mutate()
            }}
          >
            <FieldGroup className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field className="sm:col-span-2">
                  <FieldLabel>Nama badan usaha</FieldLabel>
                  <Input
                    required
                    maxLength={150}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </Field>
                <Field>
                  <FieldLabel>Tahap persetujuan PO (1–5)</FieldLabel>
                  <Input
                    required
                    type="number"
                    min={1}
                    max={5}
                    value={form.po_approval_steps}
                    onChange={(e) =>
                      setForm({ ...form, po_approval_steps: e.target.value })
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel>Logo PT (PNG/JPG/WebP, maks. 2 MB)</FieldLabel>
                  <Input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                  />
                </Field>
              </div>

              <TaxFieldsSection
                idPrefix="unit"
                npwp={form.npwp}
                isPkp={form.is_pkp}
                defaultTaxCode={form.default_tax_code}
                pkpDescription="Centang jika entitas PT ini berstatus PKP dan wajib memungut serta melaporkan PPN."
                onNpwpChange={(npwp) => setForm({ ...form, npwp })}
                onPkpChange={(is_pkp) => setForm({ ...form, is_pkp })}
                onDefaultTaxCodeChange={(default_tax_code) =>
                  setForm({ ...form, default_tax_code })
                }
              />

              <Field>
                <FieldLabel>Alamat kop surat</FieldLabel>
                <Textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel>Nama bank</FieldLabel>
                  <Input
                    maxLength={80}
                    value={form.bank_name}
                    onChange={(e) =>
                      setForm({ ...form, bank_name: e.target.value })
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel>Nomor rekening</FieldLabel>
                  <Input
                    maxLength={80}
                    value={form.bank_account_no}
                    onChange={(e) =>
                      setForm({ ...form, bank_account_no: e.target.value })
                    }
                  />
                </Field>
                <Field className="sm:col-span-2">
                  <FieldLabel>Nama pemilik rekening</FieldLabel>
                  <Input
                    maxLength={150}
                    value={form.bank_account_name}
                    onChange={(e) =>
                      setForm({ ...form, bank_account_name: e.target.value })
                    }
                  />
                </Field>
              </div>
            </FieldGroup>
            <ErrorMessage error={save.error} />
            <DialogFooter showCloseButton>
              <Button type="submit" loading={save.isPending}>
                Simpan Profil
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
