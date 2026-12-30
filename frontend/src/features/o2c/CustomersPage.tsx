import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { ArrowUpRight, Pen, Plus, Refresh, Search, Users, X } from "@/components/icons"
import { Badge } from "@/components/ui/badge"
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
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { DataTable } from "@/components/layout/DataTable"
import { MetricCard } from "@/components/layout/MetricCard"
import {
  EmptyState,
  ErrorMessage,
  Pagination,
} from "@/components/layout/feedback"
import { OptionSelect } from "@/components/layout/OptionSelect"
import { TaxInfoSummary } from "@/features/master-data/MasterDataFields"
import { hasFullAccess, type BusinessUnit, type Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { rupiah } from "@/utils/format"
import { CreateCustomerDialog } from "./O2cDialogs"
import {
  canOperateSales,
  centsToDecimal,
  type Customer,
  paginatedItems,
  paginatedMeta,
  toCents,
  useO2cList,
  useO2cLookups,
} from "./queries"

function isInternalCustomer(customer: Customer): boolean {
  return Boolean(
    customer.is_internal || customer.linked_business_unit_id !== null
  )
}

export function CustomersPage({
  unit,
  unitInfo,
  units,
  role,
  onOpenSalesOrder,
}: {
  unit: number
  unitInfo?: BusinessUnit
  units: BusinessUnit[]
  role: Role
  onOpenSalesOrder: (salesOrderId: number) => void
}) {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [pkpFilter, setPkpFilter] = useState("all")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)

  const query = useO2cList<Customer>(unit, "/customers", page)
  const lookups = useO2cLookups(unit)
  const canCreate = canOperateSales(role)
  const full = hasFullAccess(role)

  const unitById = useMemo(
    () => new Map(units.map((u) => [u.id, u])),
    [units]
  )

  const statsByCustomer = useMemo(() => {
    const map = new Map<
      number,
      { count: number; totalCents: bigint; latestOrderId: number }
    >()
    for (const order of lookups.lists.orders) {
      const current = map.get(order.customer_id)
      const orderCents = toCents(order.total_amount)
      if (!current) {
        map.set(order.customer_id, {
          count: 1,
          totalCents: orderCents,
          latestOrderId: order.id,
        })
      } else {
        current.count += 1
        current.totalCents += orderCents
      }
    }
    return map
  }, [lookups.lists.orders])

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return paginatedItems(query.data).filter((customer) => {
      const internal = isInternalCustomer(customer)
      if (typeFilter === "external" && internal) return false
      if (typeFilter === "intercompany" && !internal) return false
      if (pkpFilter === "pkp" && !customer.is_pkp) return false
      if (pkpFilter === "non_pkp" && customer.is_pkp) return false
      if (!term) return true
      return (
        (customer.name ?? "").toLowerCase().includes(term) ||
        (customer.code ?? "").toLowerCase().includes(term) ||
        (customer.npwp ?? "").toLowerCase().includes(term)
      )
    })
  }, [query.data, search, typeFilter, pkpFilter])

  const meta = paginatedMeta(query.data)

  const hasFilters =
    Boolean(search.trim()) || typeFilter !== "all" || pkpFilter !== "all"

  const channelSummary = useMemo(() => {
    const all = lookups.lists.customers
    const intercompany = all.filter((c) => isInternalCustomer(c)).length
    const pkp = all.filter((c) => Boolean(c.is_pkp)).length
    return {
      total: all.length,
      external: all.length - intercompany,
      intercompany,
      pkp,
    }
  }, [lookups.lists.customers])

  const columns: ColumnDef<Customer>[] = [
    {
      accessorKey: "code",
      header: "Kode",
      cell: ({ row }) => (
        <span className="tabular-nums text-xs font-semibold">
          {row.original.code || "-"}
        </span>
      ),
    },
    {
      accessorKey: "name",
      header: "Pelanggan",
      cell: ({ row }) => {
        const linked = row.original.linked_business_unit_id
          ? unitById.get(row.original.linked_business_unit_id)
          : undefined
        const internal = isInternalCustomer(row.original)
        return (
          <div className="flex max-w-52 flex-col gap-1 whitespace-normal">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{row.original.name}</span>
              {internal ? (
                <Badge variant="intercompany">
                  Internal{linked ? ` (${linked.code})` : ""}
                </Badge>
              ) : (
                <Badge variant="outline">Eksternal</Badge>
              )}
            </div>
            {linked &&
              linked.name.trim().toLowerCase() !==
                row.original.name.trim().toLowerCase() && (
                <span className="text-xs text-muted-foreground">
                  PT Terkait: {linked.code} - {linked.name}
                </span>
              )}
          </div>
        )
      },
    },
    {
      id: "tax",
      header: "Informasi PPN",
      cell: ({ row }) => (
        <TaxInfoSummary
          npwp={row.original.npwp}
          isPkp={Boolean(row.original.is_pkp)}
          defaultTaxCode={row.original.default_tax_code}
        />
      ),
    },
    {
      id: "orders",
      header: () => <div className="text-right">Sales Order</div>,
      cell: ({ row }) => {
        const stat = statsByCustomer.get(row.original.id)
        return (
          <div className="text-right tabular-nums">
            {stat ? stat.count.toLocaleString("id-ID") : "0"}
          </div>
        )
      },
    },
    {
      id: "volume",
      header: () => <div className="text-right">Nilai Penjualan</div>,
      cell: ({ row }) => {
        const stat = statsByCustomer.get(row.original.id)
        return (
          <div className="text-right font-medium tabular-nums">
            {stat ? rupiah(centsToDecimal(stat.totalCents)) : rupiah(0)}
          </div>
        )
      },
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => {
        const active =
          row.original.is_active === undefined
            ? true
            : Boolean(row.original.is_active)
        return (
          <Badge variant={active ? "success" : "outline"}>
            {active ? "Aktif" : "Nonaktif"}
          </Badge>
        )
      },
    },
    {
      id: "actions",
      header: () => <div className="text-right">Aksi</div>,
      cell: ({ row }) => {
        const stat = statsByCustomer.get(row.original.id)
        const internal = isInternalCustomer(row.original)
        const canEdit = canCreate && (!internal || full)
        return (
          <div className="flex justify-end gap-1.5">
            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingCustomer(row.original)
                  setDialogOpen(true)
                }}
              >
                <Pen aria-hidden data-icon="inline-start" />
                Ubah
              </Button>
            )}
            {stat && (
              <Button
                variant="outline"
                size="sm"
                aria-label="Buka SO terbaru"
                onClick={() => onOpenSalesOrder(stat.latestOrderId)}
              >
                SO <ArrowUpRight aria-hidden data-icon="inline-end" />
              </Button>
            )}
          </div>
        )
      },
    },
  ]

  return (
    <>
      <ErrorMessage error={query.error} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          loading={query.isPending}
          label="Total pelanggan"
          value={channelSummary.total.toLocaleString("id-ID")}
          active={typeFilter === "all" && pkpFilter === "all"}
          onClick={() => {
            setTypeFilter("all")
            setPkpFilter("all")
          }}
        />
        <MetricCard
          loading={query.isPending}
          label="Pembeli eksternal"
          value={channelSummary.external.toLocaleString("id-ID")}
          active={typeFilter === "external"}
          onClick={() =>
            setTypeFilter((prev) => (prev === "external" ? "all" : "external"))
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Internal (Antar-PT)"
          value={channelSummary.intercompany.toLocaleString("id-ID")}
          tone="primary"
          active={typeFilter === "intercompany"}
          onClick={() =>
            setTypeFilter((prev) =>
              prev === "intercompany" ? "all" : "intercompany"
            )
          }
        />
        <MetricCard
          loading={query.isPending}
          label="Berstatus PKP"
          value={channelSummary.pkp.toLocaleString("id-ID")}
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
            <CardTitle>Daftar pelanggan</CardTitle>
            <CardDescription>
              {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
              {query.data
                ? `${meta.total.toLocaleString("id-ID")} pelanggan`
                : "Pelanggan untuk PT aktif"}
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
                  onChange={(event) => setSearch(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter berdasarkan kanal"
                className="w-40"
                value={typeFilter}
                options={[
                  { value: "all", label: "Semua tipe" },
                  { value: "external", label: "Eksternal" },
                  { value: "intercompany", label: "Internal (Antar-PT)" },
                ]}
                onChange={(value) => setTypeFilter(value || "all")}
              />
              <OptionSelect
                label="Filter berdasarkan PKP"
                className="w-36"
                value={pkpFilter}
                options={[
                  { value: "all", label: "Semua pajak" },
                  { value: "pkp", label: "PKP" },
                  { value: "non_pkp", label: "Non-PKP" },
                ]}
                onChange={(value) => setPkpFilter(value || "all")}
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
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      size="icon"
                      variant="outline"
                      disabled={query.isFetching}
                      onClick={() => void query.refetch()}
                      aria-label="Muat ulang daftar pelanggan"
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(query.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Muat ulang pelanggan</TooltipContent>
              </Tooltip>
              {canCreate && (
                <Button
                  onClick={() => {
                    setEditingCustomer(null)
                    setDialogOpen(true)
                  }}
                >
                  <Plus aria-hidden data-icon="inline-start" />
                  Pelanggan Baru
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
              icon={Users}
              title={
                hasFilters
                  ? "Tidak ada pelanggan yang cocok"
                  : "Belum ada pelanggan"
              }
              description={
                hasFilters
                  ? "Coba hapus pencarian atau ubah filter tipe dan PKP."
                  : "Tambahkan pelanggan eksternal untuk PT ini atau konversi PO intercompany untuk mendaftarkan pembeli internal otomatis."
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
                ) : canCreate ? (
                  <Button
                    onClick={() => {
                      setEditingCustomer(null)
                      setDialogOpen(true)
                    }}
                  >
                    <Plus aria-hidden data-icon="inline-start" />
                    Pelanggan Baru
                  </Button>
                ) : undefined
              }
            />
          )}
        </CardContent>
        {query.data && meta.last_page > 1 && (
          <CardFooter className="justify-end">
            <Pagination
              page={page}
              lastPage={meta.last_page}
              change={setPage}
            />
          </CardFooter>
        )}
      </Card>

      <CreateCustomerDialog
        unit={unit}
        units={units}
        allowInternal={full}
        editing={editingCustomer}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </>
  )
}
