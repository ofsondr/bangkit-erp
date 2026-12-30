import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Pen, Plus, Refresh, Search, Users, X } from "@/components/icons"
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
  type CustomerMasterRow,
  TAX_INHERIT_VALUE,
  type UnitRow,
} from "./types"

const NO_LINKED_UNIT = "NONE"

export function CustomersTab({
  full,
  holding,
  units,
  activeUnit,
}: {
  full: boolean
  holding: boolean
  units: BusinessUnit[]
  activeUnit: number | null
}) {
  const client = useQueryClient()
  const [search, setSearch] = useState("")
  const [unitFilter, setUnitFilter] = useState("all")
  const [channelFilter, setChannelFilter] = useState("all")
  const [pkpFilter, setPkpFilter] = useState("all")
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<CustomerMasterRow | null>(null)

  const defaultUnitId = String(activeUnit ?? units[0]?.id ?? "")

  const [form, setForm] = useState({
    business_unit_id: defaultUnitId,
    code: "",
    name: "",
    npwp: "",
    is_pkp: false,
    default_tax_code: TAX_INHERIT_VALUE,
    phone: "",
    address: "",
    is_internal: false,
    linked_business_unit_id: NO_LINKED_UNIT,
    is_active: true,
  })

  const query = useQuery({
    queryKey: ["admin", "customers"],
    queryFn: ({ signal }) =>
      getData<{ data: CustomerMasterRow[] }>("/admin/customers", signal),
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
        business_unit_id: Number(form.business_unit_id || defaultUnitId),
        code: form.code.trim() || null,
        name: form.name.trim(),
        npwp: form.npwp.trim() || null,
        is_pkp: form.is_pkp,
        default_tax_code:
          form.default_tax_code === TAX_INHERIT_VALUE
            ? null
            : form.default_tax_code,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        is_internal: form.is_internal,
        linked_business_unit_id:
          form.is_internal && form.linked_business_unit_id !== NO_LINKED_UNIT
            ? Number(form.linked_business_unit_id)
            : null,
        is_active: form.is_active,
      }
      return editing
        ? putData(`/admin/customers/${editing.id}`, payload)
        : postData("/admin/customers", payload)
    },
    onSuccess: async () => {
      toast.success(
        editing ? "Data pelanggan diperbarui" : "Pelanggan berhasil ditambahkan"
      )
      setOpen(false)
      await client.invalidateQueries({ queryKey: ["admin", "customers"] })
      await client.invalidateQueries({
        predicate: ({ queryKey }) =>
          queryKey[0] === "unit" && queryKey[2] === "o2c",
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
      if (unitFilter !== "all" && String(row.business_unit_id) !== unitFilter) {
        return false
      }
      if (channelFilter === "internal" && !row.is_internal) return false
      if (channelFilter === "external" && row.is_internal) return false
      if (pkpFilter === "pkp" && !row.is_pkp) return false
      if (pkpFilter === "non_pkp" && row.is_pkp) return false
      if (!term) return true
      return (
        row.name.toLowerCase().includes(term) ||
        (row.code ?? "").toLowerCase().includes(term) ||
        (row.npwp ?? "").toLowerCase().includes(term) ||
        (row.linked_unit_code ?? "").toLowerCase().includes(term)
      )
    })
  }, [allRows, search, unitFilter, channelFilter, pkpFilter])

  const hasFilters =
    Boolean(search.trim()) ||
    unitFilter !== "all" ||
    channelFilter !== "all" ||
    pkpFilter !== "all"

  function openNew() {
    setEditing(null)
    setForm({
      business_unit_id:
        unitFilter !== "all" ? unitFilter : defaultUnitId,
      code: "",
      name: "",
      npwp: "",
      is_pkp: false,
      default_tax_code: TAX_INHERIT_VALUE,
      phone: "",
      address: "",
      is_internal: false,
      linked_business_unit_id: NO_LINKED_UNIT,
      is_active: true,
    })
    save.reset()
    setOpen(true)
  }

  function openEdit(row: CustomerMasterRow) {
    setEditing(row)
    setForm({
      business_unit_id: String(row.business_unit_id),
      code: row.code ?? "",
      name: row.name,
      npwp: row.npwp ?? "",
      is_pkp: Boolean(row.is_pkp),
      default_tax_code: row.default_tax_code ?? TAX_INHERIT_VALUE,
      phone: row.phone ?? "",
      address: row.address ?? "",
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

  const columns: ColumnDef<CustomerMasterRow>[] = [
    {
      accessorKey: "code",
      header: "Kode",
      cell: ({ row }) => (
        <span className="tabular-nums text-xs font-semibold text-foreground">
          {row.original.code || "-"}
        </span>
      ),
    },
    {
      accessorKey: "name",
      header: "Pelanggan",
      cell: ({ row }) => (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.is_internal && (
              <Badge variant="intercompany">
                Internal
                {row.original.linked_unit_code
                  ? ` (${row.original.linked_unit_code})`
                  : ""}
              </Badge>
            )}
          </div>
          {holding && unitFilter === "all" && (
            <span className="text-xs text-muted-foreground">
              Unit: {row.original.business_unit_code} -{" "}
              {row.original.business_unit_name}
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
      id: "contact",
      header: "Kontak",
      cell: ({ row }) => (
        <div className="flex max-w-48 flex-col gap-0.5 text-xs leading-4 text-muted-foreground">
          <span className="text-foreground">{row.original.phone || "-"}</span>
          {row.original.address && (
            <span className="truncate">{row.original.address}</span>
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

  const linkableUnits = units.filter(
    (u) => String(u.id) !== form.business_unit_id
  )

  return (
    <div className="flex flex-col gap-6">
      <ErrorMessage error={query.error} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          loading={query.isPending}
          label="Total pelanggan"
          value={summary.total.toLocaleString("id-ID")}
          active={channelFilter === "all" && pkpFilter === "all"}
          onClick={() => {
            setChannelFilter("all")
            setPkpFilter("all")
          }}
        />
        <MetricCard
          loading={query.isPending}
          label="Internal (Antar-PT)"
          value={summary.internal.toLocaleString("id-ID")}
          tone="primary"
          active={channelFilter === "internal"}
          onClick={() =>
            setChannelFilter((prev) =>
              prev === "internal" ? "all" : "internal"
            )
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Pelanggan eksternal"
          value={summary.external.toLocaleString("id-ID")}
          active={channelFilter === "external"}
          onClick={() =>
            setChannelFilter((prev) =>
              prev === "external" ? "all" : "external"
            )
          }
        />
        <MetricCard
          loading={query.isPending}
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
            <CardTitle>Daftar master pelanggan</CardTitle>
            <CardDescription>
              Kelola data pelanggan eksternal dan internal antar-PT beserta
              NPWP, status PKP, dan kode pajak PPN default.
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-60">
                <InputGroupInput
                  type="search"
                  aria-label="Cari pelanggan"
                  placeholder="Cari nama, kode, NPWP…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              {holding && units.length > 1 && (
                <OptionSelect
                  label="Filter unit bisnis"
                  className="w-36"
                  value={unitFilter}
                  options={[
                    { value: "all", label: "Semua PT" },
                    ...units.map((u) => ({ value: String(u.id), label: u.code })),
                  ]}
                  onChange={(v) => setUnitFilter(v || "all")}
                />
              )}
              <OptionSelect
                label="Filter tipe pelanggan"
                className="w-40"
                value={channelFilter}
                options={[
                  { value: "all", label: "Semua tipe" },
                  { value: "internal", label: "Internal (Antar-PT)" },
                  { value: "external", label: "Eksternal" },
                ]}
                onChange={(v) => setChannelFilter(v || "all")}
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
                    setUnitFilter("all")
                    setChannelFilter("all")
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
                aria-label="Muat ulang daftar pelanggan"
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
                Tambah Pelanggan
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
              icon={Users}
              title={
                hasFilters
                  ? "Tidak ada pelanggan yang cocok"
                  : "Belum ada data pelanggan"
              }
              description={
                hasFilters
                  ? "Ubah kata kunci pencarian atau reset filter untuk melihat pelanggan lainnya."
                  : "Tambahkan master pelanggan eksternal maupun internal antar-PT beserta profil PPN-nya."
              }
              action={
                hasFilters ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch("")
                      setUnitFilter("all")
                      setChannelFilter("all")
                      setPkpFilter("all")
                    }}
                  >
                    Reset filter
                  </Button>
                ) : (
                  <Button onClick={openNew}>
                    <Plus aria-hidden data-icon="inline-start" />
                    Tambah Pelanggan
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
            <DialogTitle>
              {editing ? "Ubah pelanggan" : "Tambah pelanggan baru"}
            </DialogTitle>
            <DialogDescription>
              Lengkapi identitas pelanggan, penanda internal antar-PT, serta
              informasi NPWP, PKP, dan kode PPN default.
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
              {holding && (
                <Field>
                  <FieldLabel>Unit bisnis pemilik</FieldLabel>
                  <OptionSelect
                    label="Unit bisnis pemilik"
                    value={form.business_unit_id}
                    options={units.map((u) => ({
                      value: String(u.id),
                      label: `${u.code} - ${u.name}`,
                    }))}
                    onChange={(value) =>
                      setForm((prev) => ({
                        ...prev,
                        business_unit_id: value,
                        linked_business_unit_id:
                          prev.linked_business_unit_id === value
                            ? NO_LINKED_UNIT
                            : prev.linked_business_unit_id,
                      }))
                    }
                  />
                </Field>
              )}

              <InternalToggleBox
                id="customer-internal"
                checked={form.is_internal}
                disabled={!full}
                label="Pelanggan Internal (Antar-PT)"
                description="Centang jika pelanggan ini merupakan entitas internal dalam Bangkit Group untuk transaksi intercompany."
                lockedHint="Hanya administrator Holding (Owner/Admin/Superadmin) yang dapat menandai pelanggan internal antar-PT."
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
                      ...linkableUnits.map((u) => ({
                        value: String(u.id),
                        label: `${u.code} - ${u.name}`,
                      })),
                    ]}
                    onChange={handleLinkedUnitSelect}
                  />
                  <FieldDescription>
                    Memilih PT terkait akan membantu mengisi nama, NPWP, dan
                    status PPN otomatis serta menyinkronkan profil PT.
                  </FieldDescription>
                </Field>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel>Kode pelanggan (opsional)</FieldLabel>
                  <Input
                    maxLength={30}
                    className="tabular-nums"
                    placeholder={form.is_internal ? "cth. INT-BMU" : "cth. CUST-001"}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                  />
                </Field>
                <Field>
                  <FieldLabel>Nama pelanggan</FieldLabel>
                  <Input
                    required
                    maxLength={150}
                    placeholder="cth. Restoran Nusantara"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </Field>
              </div>

              <TaxFieldsSection
                idPrefix="customer"
                npwp={form.npwp}
                isPkp={form.is_pkp}
                defaultTaxCode={form.default_tax_code}
                pkpDescription="Centang jika pelanggan berstatus PKP dan memerlukan penerbitan Faktur Pajak Keluaran."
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
                    placeholder="cth. 021-7209415"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </Field>
                <Field orientation="horizontal" className="self-end pb-1.5">
                  <Switch
                    id="customer-active"
                    checked={form.is_active}
                    onCheckedChange={(checked) =>
                      setForm({ ...form, is_active: checked })
                    }
                  />
                  <FieldLabel htmlFor="customer-active">
                    Pelanggan aktif
                  </FieldLabel>
                </Field>
              </div>

              <Field>
                <FieldLabel>Alamat</FieldLabel>
                <Textarea
                  rows={2}
                  placeholder="Alamat pengiriman atau alamat faktur pelanggan"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Field>
            </FieldGroup>
            <ErrorMessage error={save.error} />
            <DialogFooter showCloseButton>
              <Button type="submit" loading={save.isPending}>
                Simpan Pelanggan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
