import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Package, Pen, Plus, Refresh, Search, X } from "@/components/icons"
import { toast } from "sonner"
import { DataTable } from "@/components/layout/DataTable"
import { EmptyState, ErrorMessage } from "@/components/layout/feedback"
import { MetricCard } from "@/components/layout/MetricCard"
import { OptionSelect } from "@/components/layout/OptionSelect"
import { VatBadge } from "@/components/layout/VatBadge"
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
import { errorMessage, getData, postData, putData } from "@/lib/api"
import { cn } from "@/lib/utils"
import { formatCodeLabel, itemCategoryLabels } from "@/utils/format"
import {
  defaultItemTaxCode,
  needsSkuVerificationNote,
  POULTRY_EXEMPT_SKU_NOTE,
  VAT_CODE_META,
  VAT_OPTIONS,
} from "@/utils/vat"
import type { ItemRow } from "./types"

const categories = [
  "FEED",
  "DOC",
  "OVK",
  "LIVE_BIRD",
  "SBB_SBL",
  "PACKAGING",
  "LOGISTICS",
  "OTHER",
] as const
const uoms = ["Sak", "Kg", "Box", "Ekor", "Pcs", "Trip"] as const

export function ItemsTab() {
  const client = useQueryClient()
  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [vatFilter, setVatFilter] = useState("all")
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<ItemRow | null>(null)
  const [form, setForm] = useState({
    sku: "",
    name: "",
    category: "FEED",
    tax_code: "AUTO",
    default_uom: "Sak",
    is_active: true,
  })

  const query = useQuery({
    queryKey: ["admin", "items"],
    queryFn: ({ signal }) =>
      getData<{ data: ItemRow[] }>("/admin/items", signal),
  })

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        tax_code: form.tax_code === "AUTO" ? null : form.tax_code,
      }
      return editing
        ? putData(`/admin/items/${editing.id}`, payload)
        : postData("/admin/items", payload)
    },
    onSuccess: async () => {
      toast.success(
        editing ? "Data item diperbarui" : "Item berhasil ditambahkan"
      )
      setOpen(false)
      await client.invalidateQueries({ queryKey: ["admin", "items"] })
      await client.invalidateQueries({
        predicate: ({ queryKey }) =>
          queryKey[0] === "master" || queryKey[2] === "master-data",
      })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const allRows = useMemo(() => query.data?.data ?? [], [query.data])

  const summary = useMemo(() => {
    let taxable = 0
    let exempt = 0
    let active = 0
    for (const row of allRows) {
      const code = defaultItemTaxCode(row)
      if (code === "STANDARD" || code === "LUXURY") taxable += 1
      if (code === "EXEMPT") exempt += 1
      if (row.is_active) active += 1
    }
    return { total: allRows.length, taxable, exempt, active }
  }, [allRows])

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return allRows.filter((row) => {
      const effectiveCode = defaultItemTaxCode(row)
      if (categoryFilter !== "all" && row.category !== categoryFilter) {
        return false
      }
      if (vatFilter === "TAXABLE" && !["STANDARD", "LUXURY"].includes(effectiveCode)) {
        return false
      }
      if (vatFilter !== "all" && vatFilter !== "TAXABLE" && effectiveCode !== vatFilter) {
        return false
      }
      if (!term) return true
      return (
        row.sku.toLowerCase().includes(term) ||
        row.name.toLowerCase().includes(term)
      )
    })
  }, [allRows, search, categoryFilter, vatFilter])

  const hasFilters =
    Boolean(search.trim()) || categoryFilter !== "all" || vatFilter !== "all"

  const columns: ColumnDef<ItemRow>[] = [
    {
      accessorKey: "sku",
      header: "SKU",
      cell: ({ row }) => (
        <span className="tabular-nums text-xs font-semibold">
          {row.original.sku}
        </span>
      ),
    },
    {
      accessorKey: "name",
      header: "Nama Item",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
      accessorKey: "category",
      header: "Kategori",
      cell: ({ row }) => (
        <Badge variant="secondary">
          {itemCategoryLabels[row.original.category] ??
            formatCodeLabel(row.original.category)}
        </Badge>
      ),
    },
    {
      id: "tax_code",
      header: "Klasifikasi & Info PPN",
      cell: ({ row }) => {
        const effectiveCode = defaultItemTaxCode(row.original)
        const meta = VAT_CODE_META[effectiveCode]
        return (
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <VatBadge code={effectiveCode} compact />
              <span className="text-xs text-muted-foreground">
                {row.original.tax_code ? "Khusus SKU" : "Default kategori"}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              {meta.rateLabel}
            </span>
          </div>
        )
      },
    },
    { accessorKey: "default_uom", header: "Satuan Default" },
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
      cell: ({ row }) => (
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setEditing(row.original)
              setForm({
                sku: row.original.sku,
                name: row.original.name,
                category: row.original.category,
                tax_code: row.original.tax_code ?? "AUTO",
                default_uom: row.original.default_uom,
                is_active: Boolean(row.original.is_active),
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

  const previewTaxCode =
    form.tax_code === "AUTO"
      ? defaultItemTaxCode({ category: form.category })
      : form.tax_code
  const previewMeta =
    VAT_CODE_META[previewTaxCode as keyof typeof VAT_CODE_META] ??
    VAT_CODE_META.STANDARD

  return (
    <div className="flex flex-col gap-6">
      <ErrorMessage error={query.error} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          loading={query.isPending}
          label="Total item"
          value={summary.total.toLocaleString("id-ID")}
          active={vatFilter === "all"}
          onClick={() => setVatFilter("all")}
        />
        <MetricCard
          loading={query.isPending}
          label="Kena PPN (11% / 12%)"
          value={summary.taxable.toLocaleString("id-ID")}
          tone="primary"
          active={vatFilter === "TAXABLE"}
          onClick={() =>
            setVatFilter((prev) => (prev === "TAXABLE" ? "all" : "TAXABLE"))
          }
        />
        <MetricCard
          loading={query.isPending}
          label="PPN Dibebaskan (0%)"
          value={summary.exempt.toLocaleString("id-ID")}
          tone="success"
          active={vatFilter === "EXEMPT"}
          onClick={() =>
            setVatFilter((prev) => (prev === "EXEMPT" ? "all" : "EXEMPT"))
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Item aktif"
          value={summary.active.toLocaleString("id-ID")}
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Katalog item &amp; klasifikasi PPN</CardTitle>
            <CardDescription>
              Daftar SKU operasional unggas bersama, satuan default, dan
              perlakuan PPN (DPP 11/12, 12%, dibebaskan, atau non-objek).
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-60">
                <InputGroupInput
                  type="search"
                  aria-label="Cari SKU atau nama item"
                  placeholder="Cari SKU atau nama item…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter kategori"
                className="w-36"
                value={categoryFilter}
                options={[
                  { value: "all", label: "Semua kategori" },
                  ...categories.map((cat) => ({
                    value: cat,
                    label: itemCategoryLabels[cat] ?? formatCodeLabel(cat),
                  })),
                ]}
                onChange={(v) => setCategoryFilter(v || "all")}
              />
              <OptionSelect
                label="Filter PPN"
                className="w-40"
                value={vatFilter}
                options={[
                  { value: "all", label: "Semua PPN" },
                  { value: "TAXABLE", label: "Kena PPN (11%/12%)" },
                  ...VAT_OPTIONS,
                ]}
                onChange={(v) => setVatFilter(v || "all")}
              />
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch("")
                    setCategoryFilter("all")
                    setVatFilter("all")
                  }}
                >
                  <X aria-hidden data-icon="inline-start" />
                  Reset
                </Button>
              )}
              <Button
                size="icon"
                variant="outline"
                aria-label="Muat ulang katalog item"
                disabled={query.isFetching}
                onClick={() => void query.refetch()}
              >
                <Refresh
                  aria-hidden
                  className={cn(query.isFetching && "animate-spin")}
                />
              </Button>
              <Button
                onClick={() => {
                  setEditing(null)
                  setForm({
                    sku: "",
                    name: "",
                    category: "FEED",
                    tax_code: "AUTO",
                    default_uom: "Sak",
                    is_active: true,
                  })
                  save.reset()
                  setOpen(true)
                }}
              >
                <Plus aria-hidden data-icon="inline-start" />
                Tambah Item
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
              icon={Package}
              title={
                hasFilters
                  ? "Tidak ada item yang cocok"
                  : "Belum ada data item"
              }
              description={
                hasFilters
                  ? "Coba ubah pencarian atau reset filter kategori dan PPN."
                  : "Tambahkan SKU operasional untuk transaksi pembelian dan penjualan."
              }
              action={
                hasFilters ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch("")
                      setCategoryFilter("all")
                      setVatFilter("all")
                    }}
                  >
                    Reset filter
                  </Button>
                ) : undefined
              }
            />
          )}
          <p className="border-t border-hairline bg-elevated/60 px-(--card-padding) py-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              Catatan verifikasi SKU:
            </span>{" "}
            {POULTRY_EXEMPT_SKU_NOTE}
          </p>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Ubah item" : "Tambah item baru"}</DialogTitle>
            <DialogDescription>
              Atur kode SKU, kategori unggas, satuan default, dan klasifikasi
              PPN item.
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
                <Field>
                  <FieldLabel>SKU</FieldLabel>
                  <Input
                    required
                    maxLength={50}
                    className="tabular-nums"
                    placeholder="cth. FEED-BR1"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  />
                </Field>
                <Field>
                  <FieldLabel>Satuan default</FieldLabel>
                  <OptionSelect
                    label="Satuan default"
                    value={form.default_uom}
                    options={uoms.map((u) => ({ value: u, label: u }))}
                    onChange={(value) =>
                      setForm({ ...form, default_uom: value })
                    }
                  />
                </Field>
              </div>
              <Field>
                <FieldLabel>Nama item</FieldLabel>
                <Input
                  required
                  maxLength={150}
                  placeholder="cth. Pakan Broiler Starter BR-1 (50 kg)"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel>Kategori</FieldLabel>
                <OptionSelect
                  label="Kategori item"
                  value={form.category}
                  options={categories.map((cat) => ({
                    value: cat,
                    label: itemCategoryLabels[cat] ?? formatCodeLabel(cat),
                  }))}
                  onChange={(value) => setForm({ ...form, category: value })}
                />
              </Field>
              <div className="surface-inset flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Klasifikasi PPN Item
                  </span>
                  <VatBadge code={previewTaxCode} compact />
                </div>
                <Field>
                  <FieldLabel>Kode pajak PPN</FieldLabel>
                  <OptionSelect
                    label="Klasifikasi PPN item"
                    value={form.tax_code}
                    options={[
                      {
                        value: "AUTO",
                        label: `Otomatis kategori (${VAT_CODE_META[defaultItemTaxCode({ category: form.category })].shortLabel})`,
                      },
                      ...VAT_OPTIONS,
                    ]}
                    onChange={(value) => setForm({ ...form, tax_code: value })}
                  />
                  <FieldDescription>
                    <span className="font-medium text-foreground">
                      {previewMeta.rateLabel}:
                    </span>{" "}
                    {previewMeta.description}
                  </FieldDescription>
                  {needsSkuVerificationNote(previewTaxCode, form.category) && (
                    <FieldDescription>
                      {POULTRY_EXEMPT_SKU_NOTE}
                    </FieldDescription>
                  )}
                </Field>
              </div>
              <Field orientation="horizontal">
                <Switch
                  id="item-active"
                  checked={form.is_active}
                  onCheckedChange={(checked) =>
                    setForm({ ...form, is_active: checked })
                  }
                />
                <FieldLabel htmlFor="item-active">Item aktif</FieldLabel>
              </Field>
            </FieldGroup>
            <ErrorMessage error={save.error} />
            <DialogFooter showCloseButton>
              <Button type="submit" loading={save.isPending}>
                Simpan Item
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
