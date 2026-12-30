import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Pen, Plus, Refresh, Search, ShieldAlert, X } from "@/components/icons"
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Switch } from "@/components/ui/switch"
import { errorMessage, getData, postData, putData } from "@/lib/api"
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { formatCodeLabel, roleLabels } from "@/utils/format"
import { InternalToggleBox } from "./MasterDataFields"
import type { UserRow } from "./types"

const roles: Role[] = [
  "ADMIN_UNIT",
  "APPROVER",
  "FINANCE_HOLDING",
  "OWNER",
  "ADMIN",
  "SUPERADMIN",
]

export function UsersTab({ units }: { units: BusinessUnit[] }) {
  const client = useQueryClient()
  const [search, setSearch] = useState("")
  const [internalFilter, setInternalFilter] = useState("all")
  const [roleFilter, setRoleFilter] = useState("all")
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<UserRow | null>(null)
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "ADMIN_UNIT" as Role,
    business_unit_id: String(units[0]?.id ?? ""),
    is_internal: true,
    is_active: true,
  })

  const query = useQuery({
    queryKey: ["admin", "users"],
    queryFn: ({ signal }) =>
      getData<{ data: UserRow[] }>("/admin/users", signal),
  })

  const save = useMutation({
    mutationFn: () => {
      const unitScoped = ["ADMIN_UNIT", "APPROVER"].includes(form.role)
      const body = {
        name: form.name.trim(),
        email: form.email.trim(),
        role: form.role,
        business_unit_id: unitScoped ? Number(form.business_unit_id) : null,
        is_internal: form.is_internal,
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

  const allRows = useMemo(() => query.data?.data ?? [], [query.data])

  const summary = useMemo(() => {
    const internal = allRows.filter((u) => u.is_internal).length
    const active = allRows.filter((u) => u.is_active).length
    return {
      total: allRows.length,
      internal,
      external: allRows.length - internal,
      active,
    }
  }, [allRows])

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return allRows.filter((row) => {
      if (internalFilter === "internal" && !row.is_internal) return false
      if (internalFilter === "external" && row.is_internal) return false
      if (roleFilter !== "all" && row.role !== roleFilter) return false
      if (!term) return true
      return (
        row.name.toLowerCase().includes(term) ||
        row.email.toLowerCase().includes(term) ||
        (row.business_unit_code ?? "").toLowerCase().includes(term)
      )
    })
  }, [allRows, search, internalFilter, roleFilter])

  const hasFilters =
    Boolean(search.trim()) || internalFilter !== "all" || roleFilter !== "all"

  const columns: ColumnDef<UserRow>[] = [
    {
      accessorKey: "name",
      header: "Pengguna",
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.is_internal ? (
              <Badge variant="intercompany">Internal</Badge>
            ) : (
              <Badge variant="outline">Eksternal</Badge>
            )}
          </div>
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
          {roleLabels[row.original.role] ?? formatCodeLabel(row.original.role)}
        </Badge>
      ),
    },
    {
      id: "unit",
      header: "Cakupan PT",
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
                is_internal: Boolean(row.original.is_internal),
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
    <div className="flex flex-col gap-6">
      <ErrorMessage error={query.error} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          loading={query.isPending}
          label="Total akun pengguna"
          value={summary.total.toLocaleString("id-ID")}
          active={internalFilter === "all"}
          onClick={() => setInternalFilter("all")}
        />
        <MetricCard
          loading={query.isPending}
          label="Akun Internal"
          value={summary.internal.toLocaleString("id-ID")}
          tone="primary"
          active={internalFilter === "internal"}
          onClick={() =>
            setInternalFilter((prev) =>
              prev === "internal" ? "all" : "internal"
            )
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Akun Eksternal"
          value={summary.external.toLocaleString("id-ID")}
          active={internalFilter === "external"}
          onClick={() =>
            setInternalFilter((prev) =>
              prev === "external" ? "all" : "external"
            )
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Akun aktif"
          value={summary.active.toLocaleString("id-ID")}
          tone="success"
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Pengguna &amp; kontrol akses</CardTitle>
            <CardDescription>
              Kelola akun internal grup maupun eksternal, cakupan PT, peran, dan
              kata sandi pengguna.
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-60">
                <InputGroupInput
                  type="search"
                  aria-label="Cari pengguna"
                  placeholder="Cari nama atau email…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter tipe akun"
                className="w-36"
                value={internalFilter}
                options={[
                  { value: "all", label: "Semua akun" },
                  { value: "internal", label: "Internal" },
                  { value: "external", label: "Eksternal" },
                ]}
                onChange={(v) => setInternalFilter(v || "all")}
              />
              <OptionSelect
                label="Filter peran"
                className="w-40"
                value={roleFilter}
                options={[
                  { value: "all", label: "Semua peran" },
                  ...roles.map((r) => ({
                    value: r,
                    label: roleLabels[r] ?? formatCodeLabel(r),
                  })),
                ]}
                onChange={(v) => setRoleFilter(v || "all")}
              />
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch("")
                    setInternalFilter("all")
                    setRoleFilter("all")
                  }}
                >
                  <X aria-hidden data-icon="inline-start" />
                  Reset
                </Button>
              )}
              <Button
                size="icon"
                variant="outline"
                aria-label="Muat ulang daftar pengguna"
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
                    name: "",
                    email: "",
                    password: "",
                    role: "ADMIN_UNIT",
                    business_unit_id: String(units[0]?.id ?? ""),
                    is_internal: true,
                    is_active: true,
                  })
                  save.reset()
                  setOpen(true)
                }}
              >
                <Plus aria-hidden data-icon="inline-start" />
                Tambah Pengguna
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
              icon={ShieldAlert}
              title={
                hasFilters
                  ? "Tidak ada pengguna yang cocok"
                  : "Belum ada pengguna"
              }
              description={
                hasFilters
                  ? "Coba ubah pencarian atau reset filter akun."
                  : "Tambahkan akun pengguna baru untuk mengelola operasional ERP."
              }
            />
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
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
            <FieldGroup className="flex flex-col gap-4">
              <InternalToggleBox
                id="user-internal"
                checked={form.is_internal}
                label="Akun Internal (Grup / Antar-PT)"
                description="Centang untuk akun staf internal Bangkit Group. Hapus centang jika akun diperuntukkan bagi pihak eksternal (misal auditor atau konsultan)."
                onCheckedChange={(checked) =>
                  setForm({ ...form, is_internal: checked })
                }
              />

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
              <div className="grid gap-3 sm:grid-cols-2">
                <Field className={needsUnit ? undefined : "sm:col-span-2"}>
                  <FieldLabel>Peran</FieldLabel>
                  <OptionSelect
                    label="Peran pengguna"
                    value={form.role}
                    options={roles.map((r) => ({
                      value: r,
                      label: roleLabels[r] ?? formatCodeLabel(r),
                    }))}
                    onChange={(value) =>
                      setForm({ ...form, role: value as Role })
                    }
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
              </div>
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
              <Button type="submit" loading={save.isPending}>
                Simpan Pengguna
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
