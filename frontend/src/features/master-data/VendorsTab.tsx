import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Building2, Pen, Plus, Refresh, Search, X } from "reicon-react"
import { toast } from "sonner"
import { DataTable } from "@/components/layout/DataTable"
import { EmptyState, ErrorMessage } from "@/components/layout/feedback"
import { MetricCard } from "@/components/layout/MetricCard"
import { OptionSelect } from "@/components/layout/OptionSelect"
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { errorMessage, getData, postData, putData } from "@/lib/api"
import type { BusinessUnit } from "@/lib/session"
import { cn } from "@/lib/utils"
import {
  InternalToggleBox,
  TaxFieldsSection,
  TaxInfoSummary,
} from "./MasterDataFields"
import {
  TAX_INHERIT_VALUE,
  type UnitRow,
  type VendorRow,
} from "./types"

const NO_LINKED_UNIT = "NONE"

export function VendorsTab({
  full,
  holding,
  units,
}: {
  full: boolean
  holding: boolean
  units: BusinessUnit[]
}) {
  const client = useQueryClient()
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [pkpFilter, setPkpFilter] = useState("all")
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<VendorRow | null>(null)
  const [form, setForm] = useState({
    code: "",
    name: "",
    npwp: "",
    is_pkp: false,
    default_tax_code: TAX_INHERIT_VALUE,
    phone: "",
    address: "",
    bank_account: "",
    is_internal: false,
    linked_business_unit_id: NO_LINKED_UNIT,
    is_active: true,
  })

  const query = useQuery({
    queryKey: ["admin", "vendors"],
    queryFn: ({ signal }) =>
      getData<{ data: VendorRow[] }>("/admin/vendors", signal),
  })

  const unitsDetailQuery = useQuery({
    queryKey: ["admin", "business-units"],
    queryFn: ({ signal }) =>
      getData<{ data: UnitRow[] }>("/admin/business-units", signal),
    enabled: holding && open,
  })

  const unitDetailById = useMemo(
    () => new Map((unitsDetailQuery.data?.data ?? []).map((u) => [u.id, u])),
    [unitsDetailQuery.data]
  )

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        npwp: form.npwp.trim() || null,
        is_pkp: form.is_pkp,
        default_tax_code:
          form.default_tax_code === TAX_INHERIT_VALUE
            ? null
            : form.default_tax_code,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        bank_account: form.bank_account.trim() || null,
        is_internal: form.is_internal,
        linked_business_unit_id:
          form.is_internal && form.linked_business_unit_id !== NO_LINKED_UNIT
            ? Number(form.linked_business_unit_id)
            : null,
        is_active: form.is_active,
      }
      return editing
        ? putData(`/admin/vendors/${editing.id}`, payload)
        : postData("/admin/vendors", payload)
    },
    onSuccess: async () => {
      toast.success(
        editing ? "Data vendor diperbarui" : "Vendor berhasil ditambahkan"
      )
      setOpen(false)
      await client.invalidateQueries({ queryKey: ["admin", "vendors"] })
      await client.invalidateQueries({
        predicate: ({ queryKey }) =>
          queryKey[0] === "master" || queryKey[2] === "master-data",
      })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const allRows = useMemo(() => query.data?.data ?? [], [query.data])

  const summary = useMemo(() => {
    const internal = allRows.filter((r) => r.is_internal).length
    const pkp = allRows.filter((r) => r.is_pkp).length
    return {
      total: allRows.length,
      internal,
      external: allRows.length - internal,
      pkp,
    }
  }, [allRows])

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return allRows.filter((row) => {
      if (typeFilter === "internal" && !row.is_internal) return false
      if (typeFilter === "external" && row.is_internal) return false
      if (pkpFilter === "pkp" && !row.is_pkp) return false
      if (pkpFilter === "non_pkp" && row.is_pkp) return false
      if (!term) return true
      return (
        row.code.toLowerCase().includes(term) ||
        row.name.toLowerCase().includes(term) ||
        (row.npwp ?? "").toLowerCase().includes(term) ||
        (row.linked_unit_code ?? "").toLowerCase().includes(term)
      )
    })
  }, [allRows, search, typeFilter, pkpFilter])

  const hasFilters =
    Boolean(search.trim()) || typeFilter !== "all" || pkpFilter !== "all"

  function openNew() {
    setEditing(null)
    setForm({
      code: "",
      name: "",
      npwp: "",
      is_pkp: false,
      default_tax_code: TAX_INHERIT_VALUE,
      phone: "",
      address: "",
      bank_account: "",
      is_internal: false,
      linked_business_unit_id: NO_LINKED_UNIT,
      is_active: true,
    })
    save.reset()
    setOpen(true)
  }

  function openEdit(row: VendorRow) {
    setEditing(row)
    setForm({
      code: row.code,
      name: row.name,
      npwp: row.npwp ?? "",
      is_pkp: Boolean(row.is_pkp),
      default_tax_code: row.default_tax_code ?? TAX_INHERIT_VALUE,
      phone: row.phone ?? "",
      address: row.address ?? "",
      bank_account: row.bank_account ?? "",
      is_internal: Boolean(row.is_internal),
      linked_business_unit_id: row.linked_business_unit_id
        ? String(row.linked_business_unit_id)
        : NO_LINKED_UNIT,
      is_active: Boolean(row.is_active),
    })
    save.reset()
    setOpen(true)
  }

  function handleLinkedUnitSelect(value: string) {
    const selectedId = value === NO_LINKED_UNIT ? null : Number(value)
    const unitInfo = selectedId ? unitDetailById.get(selectedId) : undefined
    const fallbackUnit = selectedId
      ? units.find((u) => u.id === selectedId)
      : undefined

    setForm((prev) => ({
      ...prev,
      linked_business_unit_id: value,
      ...(unitInfo || fallbackUnit
        ? {
            code:
              prev.code ||
              `INT-${(unitInfo ?? fallbackUnit)!.code}`,
            name: prev.name || (unitInfo ?? fallbackUnit)!.name,
            npwp: prev.npwp || unitInfo?.npwp || "",
            is_pkp: unitInfo ? Boolean(unitInfo.is_pkp) : prev.is_pkp,
            default_tax_code:
              prev.default_tax_code === TAX_INHERIT_VALUE &&
              unitInfo?.default_tax_code
                ? unitInfo.default_tax_code
                : prev.default_tax_code,
            address: prev.address || unitInfo?.address || "",
          }
        : {}),
    }))
  }

  const columns: ColumnDef<VendorRow>[] = [
    {
      accessorKey: "code",
      header: "Kode",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold">
          {row.original.code}
        </span>
      ),
    },
    {
      accessorKey: "name",
      header: "Vendor",
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{row.original.name}</span>
          {Boolean(row.original.is_internal) && (
            <Badge variant="intercompany">
              Internal
              {row.original.linked_unit_code
                ? ` (${row.original.linked_unit_code})`
                : ""}
            </Badge>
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
      id: "contact",
      header: "Kontak & Rekening",
      cell: ({ row }) => (
        <div className="flex max-w-56 flex-col gap-0.5 text-xs text-muted-foreground">
          <span className="text-foreground">{row.original.phone || "-"}</span>
          {row.original.bank_account && (
            <span className="truncate">{row.original.bank_account}</span>
          )}
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.is_active ? "success" : "outline"}>
          {row.original.is_active ? "Aktif" : "Nonaktif"}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => {
        const locked = Boolean(row.original.is_internal) && !full
        return (
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="outline"
              disabled={locked}
              onClick={() => openEdit(row.original)}
            >
              <Pen aria-hidden data-icon="inline-start" />
              Ubah
            </Button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      <ErrorMessage error={query.error} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total vendor"
          value={summary.total.toLocaleString("id-ID")}
          active={typeFilter === "all" && pkpFilter === "all"}
          onClick={() => {
            setTypeFilter("all")
            setPkpFilter("all")
          }}
        />
        <MetricCard
          label="Internal (Antar-PT)"
          value={summary.internal.toLocaleString("id-ID")}
          tone="primary"
          active={typeFilter === "internal"}
          onClick={() =>
            setTypeFilter((prev) => (prev === "internal" ? "all" : "internal"))
          }
        />
        <MetricCard
          label="Vendor eksternal"
          value={summary.external.toLocaleString("id-ID")}
          active={typeFilter === "external"}
          onClick={() =>
            setTypeFilter((prev) => (prev === "external" ? "all" : "external"))
          }
        />
        <MetricCard
          label="Berstatus PKP"
          value={summary.pkp.toLocaleString("id-ID")}
          tone="success"
          active={pkpFilter === "pkp"}
          onClick={() =>
            setPkpFilter((prev) => (prev === "pkp" ? "all" : "pkp"))
          }
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Daftar master vendor</CardTitle>
            <CardDescription>
              Vendor eksternal dan entitas internal Bangkit Group beserta
              informasi NPWP, PKP, dan kode PPN default.
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-52">
                <InputGroupInput
                  type="search"
                  aria-label="Cari vendor"
                  placeholder="Cari kode, nama, NPWP…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter tipe vendor"
                className="w-40"
                value={typeFilter}
                options={[
                  { value: "all", label: "Semua tipe" },
                  { value: "internal", label: "Internal (Antar-PT)" },
                  { value: "external", label: "Eksternal" },
                ]}
                onChange={(v) => setTypeFilter(v || "all")}
              />
              <OptionSelect
                label="Filter status PKP"
                className="w-36"
                value={pkpFilter}
                options={[
                  { value: "all", label: "Semua pajak" },
                  { value: "pkp", label: "PKP" },
                  { value: "non_pkp", label: "Non-PKP" },
                ]}
                onChange={(v) => setPkpFilter(v || "all")}
              />
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch("")
                    setTypeFilter("all")
                    setPkpFilter("all")
                  }}
                >
                  <X aria-hidden data-icon="inline-start" />
                  Reset
                </Button>
              )}
              <Button
                size="icon"
                variant="outline"
                aria-label="Muat ulang daftar vendor"
                disabled={query.isFetching}
                onClick={() => void query.refetch()}
              >
                <Refresh
                  aria-hidden
                  className={cn(query.isFetching && "animate-spin")}
                />
              </Button>
              <Button onClick={openNew}>
                <Plus aria-hidden data-icon="inline-start" />
                Tambah Vendor
              </Button>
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
              icon={Building2}
              title={
                hasFilters
                  ? "Tidak ada vendor yang cocok"
                  : "Belum ada data vendor"
              }
              description={
                hasFilters
                  ? "Ubah kata kunci pencarian atau reset filter untuk melihat vendor lainnya."
                  : "Tambahkan vendor eksternal atau entitas internal antar-PT."
              }
              action={
                hasFilters ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch("")
                      setTypeFilter("all")
                      setPkpFilter("all")
                    }}
                  >
                    Reset filter
                  </Button>
                ) : (
                  <Button onClick={openNew}>
                    <Plus aria-hidden data-icon="inline-start" />
                    Tambah Vendor
                  </Button>
                )
              }
            />
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Ubah vendor" : "Tambah vendor baru"}</DialogTitle>
            <DialogDescription>
              {editing?.is_internal
                ? "Vendor internal grup. Kelola profil legal, status PKP, dan kode PPN default."
                : "Kelola data legal, penanda internal antar-PT, informasi PPN, dan rekening vendor."}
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
              <InternalToggleBox
                id="vendor-internal"
                checked={form.is_internal}
                disabled={!full}
                label="Vendor Internal (Antar-PT)"
                description="Centang jika vendor ini merupakan entitas internal Bangkit Group untuk transaksi intercompany."
                lockedHint="Hanya administrator Holding (Owner/Admin/Superadmin) yang dapat menandai vendor internal antar-PT."
                onCheckedChange={(checked) =>
                  setForm((prev) => ({
                    ...prev,
                    is_internal: checked,
                    linked_business_unit_id: checked
                      ? prev.linked_business_unit_id
                      : NO_LINKED_UNIT,
                  }))
                }
              />

              {form.is_internal && (
                <Field>
                  <FieldLabel>Tautkan ke PT internal (opsional)</FieldLabel>
                  <OptionSelect
                    label="Tautkan ke PT internal"
                    value={form.linked_business_unit_id}
                    options={[
                      {
                        value: NO_LINKED_UNIT,
                        label: "Tanpa tautan PT spesifik",
                      },
                      ...units.map((u) => ({
                        value: String(u.id),
                        label: `${u.code} - ${u.name}`,
                      })),
                    ]}
                    onChange={handleLinkedUnitSelect}
                  />
                  <FieldDescription>
                    Satu PT hanya dapat ditautkan ke satu vendor internal untuk
                    routing PO intercompany otomatis.
                  </FieldDescription>
                </Field>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel>Kode vendor</FieldLabel>
                  <Input
                    required
                    maxLength={30}
                    className="font-mono"
                    disabled={Boolean(editing?.is_internal)}
                    placeholder={form.is_internal ? "cth. INT-BSSP" : "cth. EXT-PAKAN"}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                  />
                </Field>
                <Field>
                  <FieldLabel>Nama vendor</FieldLabel>
                  <Input
                    required
                    maxLength={150}
                    placeholder="cth. PT Sumber Pakan Nusantara"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </Field>
              </div>

              <TaxFieldsSection
                idPrefix="vendor"
                npwp={form.npwp}
                isPkp={form.is_pkp}
                defaultTaxCode={form.default_tax_code}
                pkpDescription="Centang jika vendor berstatus PKP dan menerbitkan Faktur Pajak untuk PPN Masukan."
                onNpwpChange={(npwp) => setForm({ ...form, npwp })}
                onPkpChange={(is_pkp) => setForm({ ...form, is_pkp })}
                onDefaultTaxCodeChange={(default_tax_code) =>
                  setForm({ ...form, default_tax_code })
                }
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel>Telepon</FieldLabel>
                  <Input
                    maxLength={30}
                    placeholder="cth. 021-5951420"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </Field>
                <Field orientation="horizontal" className="self-end pb-1.5">
                  <Switch
                    id="vendor-active"
                    checked={form.is_active}
                    disabled={Boolean(editing?.is_internal) && !full}
                    onCheckedChange={(checked) =>
                      setForm({ ...form, is_active: checked })
                    }
                  />
                  <FieldLabel htmlFor="vendor-active">Vendor aktif</FieldLabel>
                </Field>
              </div>

              <Field>
                <FieldLabel>Alamat</FieldLabel>
                <Textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel>Informasi rekening bank</FieldLabel>
                <Input
                  maxLength={500}
                  placeholder="Nama bank, nomor rekening, nama pemilik rekening"
                  value={form.bank_account}
                  onChange={(e) =>
                    setForm({ ...form, bank_account: e.target.value })
                  }
                />
              </Field>
            </FieldGroup>
            <ErrorMessage error={save.error} />
            <DialogFooter showCloseButton>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Spinner data-icon="inline-start" />}
                {save.isPending ? "Menyimpan…" : "Simpan Vendor"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
