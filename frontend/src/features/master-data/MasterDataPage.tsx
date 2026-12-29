import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Building2, Pen, Plus, Refresh, ShieldAlert } from "reicon-react"
import { toast } from "sonner"
import { DataTable } from "@/components/layout/DataTable"
import { ErrorMessage, EmptyState } from "@/components/layout/feedback"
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
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { errorMessage, getData, postData, putData } from "@/lib/api"
import {
  type BusinessUnit,
  type Role,
  hasFullAccess,
  hasHoldingAccess,
} from "@/lib/session"
import { cn } from "@/lib/utils"
import { itemCategoryLabels, roleLabels } from "@/utils/format"
import {
  defaultItemTaxCode,
  needsSkuVerificationNote,
  POULTRY_EXEMPT_SKU_NOTE,
  VAT_CODE_META,
  VAT_OPTIONS,
} from "@/utils/vat"

type VendorRow = {
  id: number
  code: string
  name: string
  npwp: string | null
  address: string | null
  phone: string | null
  bank_account: string | null
  is_internal: boolean
  linked_unit_code: string | null
  is_active: boolean
}

type ItemRow = {
  id: number
  sku: string
  name: string
  category: string
  tax_code?: string | null
  default_uom: string
  is_active: boolean
}

type TermRow = {
  id: number
  name: string
  days: number
  description: string | null
}

type UnitRow = {
  id: number
  code: string
  name: string
  type: string
  npwp: string | null
  address: string | null
  bank_info: { bank?: string; account_no?: string; account_name?: string } | null
  logo_url: string | null
  po_number_format: string
  seq_reset_period: string
  po_approval_steps: number
  is_active: boolean
}

type UserRow = {
  id: number
  name: string
  email: string
  role: Role
  business_unit_id: number | null
  business_unit_code: string | null
  business_unit_name: string | null
  is_active: boolean
}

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
const roles: Role[] = [
  "ADMIN_UNIT",
  "APPROVER",
  "FINANCE_HOLDING",
  "OWNER",
  "ADMIN",
  "SUPERADMIN",
]

export function MasterDataPage({
  role,
  units,
}: {
  role: Role
  units: BusinessUnit[]
}) {
  const full = hasFullAccess(role)
  const holding = hasHoldingAccess(role)
  const [tab, setTab] = useState("vendors")

  return (
    <Tabs value={tab} onValueChange={setTab} className="gap-5">
      <TabsList aria-label="Bagian master data" className="flex-wrap">
        <TabsTrigger value="vendors">Vendor</TabsTrigger>
        <TabsTrigger value="items">Item &amp; Satuan</TabsTrigger>
        <TabsTrigger value="terms">Termin Pembayaran</TabsTrigger>
        {holding && <TabsTrigger value="units">Unit Bisnis</TabsTrigger>}
        {full && <TabsTrigger value="users">Pengguna &amp; Peran</TabsTrigger>}
      </TabsList>

      <TabsContent value="vendors">
        <VendorsTab full={full} />
      </TabsContent>
      <TabsContent value="items">
        <ItemsTab />
      </TabsContent>
      <TabsContent value="terms">
        <TermsTab canWrite={holding} />
      </TabsContent>
      {holding && (
        <TabsContent value="units">
          <UnitsTab canWrite={full} />
        </TabsContent>
      )}
      {full && (
        <TabsContent value="users">
          <UsersTab units={units} />
        </TabsContent>
      )}
    </Tabs>
  )
}

function VendorsTab({ full }: { full: boolean }) {
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<VendorRow | null>(null)
  const [form, setForm] = useState({
    code: "",
    name: "",
    npwp: "",
    phone: "",
    address: "",
    bank_account: "",
    is_active: true,
  })

  const query = useQuery({
    queryKey: ["admin", "vendors"],
    queryFn: ({ signal }) => getData<{ data: VendorRow[] }>("/admin/vendors", signal),
  })

  const save = useMutation({
    mutationFn: () =>
      editing
        ? putData(`/admin/vendors/${editing.id}`, form)
        : postData("/admin/vendors", form),
    onSuccess: async () => {
      toast.success(
        editing ? "Data vendor diperbarui" : "Vendor berhasil ditambahkan"
      )
      setOpen(false)
      await client.invalidateQueries({ queryKey: ["admin", "vendors"] })
      await client.invalidateQueries({ queryKey: ["master"] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  function openNew() {
    setEditing(null)
    setForm({
      code: "",
      name: "",
      npwp: "",
      phone: "",
      address: "",
      bank_account: "",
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
      phone: row.phone ?? "",
      address: row.address ?? "",
      bank_account: row.bank_account ?? "",
      is_active: Boolean(row.is_active),
    })
    save.reset()
    setOpen(true)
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
              Internal ({row.original.linked_unit_code})
            </Badge>
          )}
        </div>
      ),
    },
    {
      id: "contact",
      header: "NPWP / Telepon",
      cell: ({ row }) => (
        <div className="flex flex-col text-xs text-muted-foreground">
          <span>{row.original.npwp || "-"}</span>
          <span>{row.original.phone || ""}</span>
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
    <>
      <ErrorMessage error={query.error} />
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Daftar vendor</CardTitle>
            <CardDescription>
              Vendor eksternal dan entitas internal Bangkit Group.
            </CardDescription>
          </div>
          <CardAction>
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
          </CardAction>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={query.data?.data}
            columns={columns}
            loading={query.isPending}
          />
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Ubah vendor" : "Tambah vendor"}</DialogTitle>
            <DialogDescription>
              {editing?.is_internal
                ? "Vendor internal grup. Kode dan relasi PT internal dilindungi."
                : "Kelola data legal dan informasi rekening vendor eksternal."}
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              save.mutate()
            }}
          >
            <FieldGroup className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel>Kode vendor</FieldLabel>
                <Input
                  required
                  maxLength={30}
                  disabled={Boolean(editing?.is_internal)}
                  placeholder="cth. EXT-PAKAN"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel>Nama vendor</FieldLabel>
                <Input
                  required
                  maxLength={150}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel>NPWP</FieldLabel>
                <Input
                  maxLength={30}
                  value={form.npwp}
                  onChange={(e) => setForm({ ...form, npwp: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel>Telepon</FieldLabel>
                <Input
                  maxLength={30}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </Field>
              <Field className="sm:col-span-2">
                <FieldLabel>Alamat</FieldLabel>
                <Textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                />
              </Field>
              <Field className="sm:col-span-2">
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
              {!editing?.is_internal && (
                <Field orientation="horizontal" className="sm:col-span-2">
                  <Switch
                    id="vendor-active"
                    checked={form.is_active}
                    onCheckedChange={(checked) =>
                      setForm({ ...form, is_active: checked })
                    }
                  />
                  <FieldLabel htmlFor="vendor-active">Vendor aktif</FieldLabel>
                </Field>
              )}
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
    </>
  )
}

function ItemsTab() {
  const client = useQueryClient()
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
    queryFn: ({ signal }) => getData<{ data: ItemRow[] }>("/admin/items", signal),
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

  const columns: ColumnDef<ItemRow>[] = [
    {
      accessorKey: "sku",
      header: "SKU",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-semibold">
          {row.original.sku}
        </span>
      ),
    },
    { accessorKey: "name", header: "Nama Item" },
    {
      accessorKey: "category",
      header: "Kategori",
      cell: ({ row }) => (
        <Badge variant="secondary">
          {itemCategoryLabels[row.original.category] ?? row.original.category}
        </Badge>
      ),
    },
    {
      id: "tax_code",
      header: "Klasifikasi PPN",
      cell: ({ row }) => {
        const effectiveCode = defaultItemTaxCode(row.original)
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <VatBadge code={effectiveCode} compact />
            {!row.original.tax_code && (
              <span className="text-[11px] text-muted-foreground">
                (Default)
              </span>
            )}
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

  return (
    <>
      <ErrorMessage error={query.error} />
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Katalog item</CardTitle>
            <CardDescription>
              Daftar item operasional unggas bersama, satuan default, dan
              klasifikasi PPN per SKU.
            </CardDescription>
          </div>
          <CardAction>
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
          </CardAction>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={query.data?.data}
            columns={columns}
            loading={query.isPending}
          />
          <p className="border-t border-border/75 bg-muted/25 px-(--card-padding) py-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              Catatan verifikasi SKU:
            </span>{" "}
            {POULTRY_EXEMPT_SKU_NOTE}
          </p>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Ubah item" : "Tambah item"}</DialogTitle>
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
            <FieldGroup>
              <Field>
                <FieldLabel>SKU</FieldLabel>
                <Input
                  required
                  maxLength={50}
                  placeholder="cth. FEED-BR1"
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel>Nama item</FieldLabel>
                <Input
                  required
                  maxLength={150}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel>Kategori</FieldLabel>
                  <OptionSelect
                    label="Kategori item"
                    value={form.category}
                    options={categories.map((cat) => ({
                      value: cat,
                      label: itemCategoryLabels[cat] ?? cat,
                    }))}
                    onChange={(value) => setForm({ ...form, category: value })}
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
                <FieldLabel>Klasifikasi PPN</FieldLabel>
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
                {needsSkuVerificationNote(previewTaxCode, form.category) && (
                  <FieldDescription>{POULTRY_EXEMPT_SKU_NOTE}</FieldDescription>
                )}
              </Field>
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
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Spinner data-icon="inline-start" />}
                {save.isPending ? "Menyimpan…" : "Simpan Item"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

function TermsTab({ canWrite }: { canWrite: boolean }) {
  const client = useQueryClient()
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
        name: form.name,
        days: Number(form.days),
        description: form.description || null,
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
      await client.invalidateQueries({ queryKey: ["master"] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const columns: ColumnDef<TermRow>[] = [
    { accessorKey: "name", header: "Nama" },
    {
      accessorKey: "days",
      header: "Durasi",
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.days} hari</span>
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
    <>
      <ErrorMessage error={query.error} />
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Termin pembayaran (TOP)</CardTitle>
            <CardDescription>
              Menentukan tanggal jatuh tempo invoice otomatis. Termin 0 hari
              mengizinkan pembayaran Tunai/COD.
            </CardDescription>
          </div>
          {canWrite && (
            <CardAction>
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
            </CardAction>
          )}
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={query.data?.data}
            columns={columns}
            loading={query.isPending}
          />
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
    </>
  )
}

function UnitsTab({ canWrite }: { canWrite: boolean }) {
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<UnitRow | null>(null)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [form, setForm] = useState({
    name: "",
    npwp: "",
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
      body.set("name", form.name)
      body.set("npwp", form.npwp)
      body.set("address", form.address)
      body.set("bank_name", form.bank_name)
      body.set("bank_account_no", form.bank_account_no)
      body.set("bank_account_name", form.bank_account_name)
      body.set("po_approval_steps", form.po_approval_steps)
      body.set("is_active", form.is_active ? "1" : "0")
      if (logoFile) body.set("logo", logoFile)
      return postData(`/admin/business-units/${editing.id}`, body)
    },
    onSuccess: async () => {
      toast.success("Profil unit bisnis diperbarui")
      setOpen(false)
      await client.invalidateQueries({ queryKey: ["admin", "business-units"] })
      await client.invalidateQueries({ queryKey: ["session"] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const columns: ColumnDef<UnitRow>[] = [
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
      header: "Entitas PT",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium">{row.original.name}</span>
          <span className="text-xs text-muted-foreground">
            {row.original.npwp ? `NPWP ${row.original.npwp}` : "Belum ada NPWP"}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "type",
      header: "Tipe",
      cell: ({ row }) => <Badge variant="secondary">{row.original.type}</Badge>,
    },
    {
      id: "format",
      header: "Penomoran PO",
      cell: ({ row }) => (
        <div className="flex flex-col text-xs">
          <span className="font-mono">{row.original.po_number_format}</span>
          <span className="text-muted-foreground">
            Reset: {row.original.seq_reset_period} ·{" "}
            {row.original.po_approval_steps} tahap persetujuan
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
    <>
      <ErrorMessage error={query.error} />
      <Card>
        <CardHeader>
          <CardTitle>Profil legal unit bisnis</CardTitle>
          <CardDescription>
            Kop surat, NPWP, rekening bank, logo, dan jumlah tahap persetujuan
            PO.
          </CardDescription>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={query.data?.data}
            columns={columns}
            loading={query.isPending}
          />
          {query.data?.data.length === 0 && (
            <EmptyState icon={Building2} title="Belum ada unit bisnis" />
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Ubah profil {editing?.code}</DialogTitle>
            <DialogDescription>
              Memperbarui detail kop surat yang dipakai pada cetakan PDF PO dan
              data vendor internal.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              save.mutate()
            }}
          >
            <FieldGroup className="grid gap-3 sm:grid-cols-2">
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
                <FieldLabel>NPWP</FieldLabel>
                <Input
                  maxLength={30}
                  value={form.npwp}
                  onChange={(e) => setForm({ ...form, npwp: e.target.value })}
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
              <Field className="sm:col-span-2">
                <FieldLabel>Alamat kop surat</FieldLabel>
                <Textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                />
              </Field>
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
              <Field className="sm:col-span-2">
                <FieldLabel>Logo PT (PNG/JPG/WebP, maks. 2 MB)</FieldLabel>
                <Input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                />
              </Field>
            </FieldGroup>
            <ErrorMessage error={save.error} />
            <DialogFooter showCloseButton>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Spinner data-icon="inline-start" />}
                {save.isPending ? "Menyimpan…" : "Simpan Profil"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

function UsersTab({ units }: { units: BusinessUnit[] }) {
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<UserRow | null>(null)
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "ADMIN_UNIT" as Role,
    business_unit_id: String(units[0]?.id ?? ""),
    is_active: true,
  })

  const query = useQuery({
    queryKey: ["admin", "users"],
    queryFn: ({ signal }) => getData<{ data: UserRow[] }>("/admin/users", signal),
  })

  const save = useMutation({
    mutationFn: () => {
      const unitScoped = ["ADMIN_UNIT", "APPROVER"].includes(form.role)
      const body = {
        name: form.name,
        email: form.email,
        role: form.role,
        business_unit_id: unitScoped ? Number(form.business_unit_id) : null,
        is_active: form.is_active,
        ...(form.password ? { password: form.password } : {}),
      }
      return editing
        ? putData(`/admin/users/${editing.id}`, body)
        : postData("/admin/users", body)
    },
    onSuccess: async () => {
      toast.success(
        editing ? "Data pengguna diperbarui" : "Pengguna berhasil dibuat"
      )
      setOpen(false)
      await client.invalidateQueries({ queryKey: ["admin", "users"] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const columns: ColumnDef<UserRow>[] = [
    {
      accessorKey: "name",
      header: "Pengguna",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium">{row.original.name}</span>
          <span className="text-xs text-muted-foreground">
            {row.original.email}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "role",
      header: "Peran",
      cell: ({ row }) => (
        <Badge variant="secondary">
          {roleLabels[row.original.role] ?? row.original.role}
        </Badge>
      ),
    },
    {
      id: "unit",
      header: "Cakupan",
      cell: ({ row }) =>
        row.original.business_unit_code
          ? `${row.original.business_unit_code} - ${row.original.business_unit_name}`
          : "Semua PT (Holding)",
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.is_active ? "success" : "destructive"}>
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
                name: row.original.name,
                email: row.original.email,
                password: "",
                role: row.original.role,
                business_unit_id: String(
                  row.original.business_unit_id ?? units[0]?.id ?? ""
                ),
                is_active: Boolean(row.original.is_active),
              })
              save.reset()
              setOpen(true)
            }}
          >
            <Pen aria-hidden data-icon="inline-start" />
            Kelola
          </Button>
        </div>
      ),
    },
  ]

  const needsUnit = ["ADMIN_UNIT", "APPROVER"].includes(form.role)

  return (
    <>
      <ErrorMessage error={query.error} />
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Pengguna &amp; kontrol akses</CardTitle>
            <CardDescription>
              Kelola akun, cakupan PT, dan kata sandi pengguna.
            </CardDescription>
          </div>
          <CardAction>
            <Button
              onClick={() => {
                setEditing(null)
                setForm({
                  name: "",
                  email: "",
                  password: "",
                  role: "ADMIN_UNIT",
                  business_unit_id: String(units[0]?.id ?? ""),
                  is_active: true,
                })
                save.reset()
                setOpen(true)
              }}
            >
              <Plus aria-hidden data-icon="inline-start" />
              Tambah Pengguna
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
            <EmptyState icon={ShieldAlert} title="Belum ada pengguna" />
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Kelola pengguna" : "Buat pengguna baru"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Kosongkan kata sandi jika tidak ingin mengubahnya."
                : "Minimal 8 karakter untuk kata sandi awal."}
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
                <FieldLabel>Nama lengkap</FieldLabel>
                <Input
                  required
                  maxLength={150}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel>Email kerja</FieldLabel>
                <Input
                  required
                  type="email"
                  maxLength={150}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </Field>
              <Field>
                <FieldLabel>
                  {editing ? "Reset kata sandi (opsional)" : "Kata sandi"}
                </FieldLabel>
                <Input
                  type="password"
                  required={!editing}
                  minLength={8}
                  placeholder={editing ? "Kosongkan jika tetap" : ""}
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                />
              </Field>
              <Field>
                <FieldLabel>Peran</FieldLabel>
                <OptionSelect
                  label="Peran pengguna"
                  value={form.role}
                  options={roles.map((r) => ({
                    value: r,
                    label: roleLabels[r] ?? r,
                  }))}
                  onChange={(value) => setForm({ ...form, role: value as Role })}
                />
              </Field>
              {needsUnit && (
                <Field>
                  <FieldLabel>PT yang ditugaskan</FieldLabel>
                  <OptionSelect
                    label="PT yang ditugaskan"
                    value={form.business_unit_id}
                    options={units.map((u) => ({
                      value: String(u.id),
                      label: `${u.code} - ${u.name}`,
                    }))}
                    onChange={(value) =>
                      setForm({ ...form, business_unit_id: value })
                    }
                  />
                </Field>
              )}
              <Field orientation="horizontal">
                <Switch
                  id="user-active"
                  checked={form.is_active}
                  onCheckedChange={(checked) =>
                    setForm({ ...form, is_active: checked })
                  }
                />
                <FieldLabel htmlFor="user-active">Akun aktif</FieldLabel>
              </Field>
            </FieldGroup>
            <ErrorMessage error={save.error} />
            <DialogFooter showCloseButton>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Spinner data-icon="inline-start" />}
                {save.isPending ? "Menyimpan…" : "Simpan Pengguna"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
