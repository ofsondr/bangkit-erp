import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { ArrowUpRight, Plus, Refresh, Search, Users, X } from "reicon-react"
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
import {
  EmptyState,
  ErrorMessage,
  Pagination,
} from "@/components/layout/feedback"
import { OptionSelect } from "@/components/layout/OptionSelect"
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { rupiah, tanggal } from "@/utils/format"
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
  const [createOpen, setCreateOpen] = useState(false)

  const query = useO2cList<Customer>(unit, "/customers", page)
  const lookups = useO2cLookups(unit)
  const canCreate = canOperateSales(role)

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
      if (typeFilter === "external" && customer.linked_business_unit_id !== null)
        return false
      if (
        typeFilter === "intercompany" &&
        customer.linked_business_unit_id === null
      )
        return false
      if (!term) return true
      return (customer.name ?? "").toLowerCase().includes(term)
    })
  }, [query.data, search, typeFilter])

  const meta = paginatedMeta(query.data)

  const hasFilters = Boolean(search.trim()) || typeFilter !== "all"

  const channelSummary = useMemo(() => {
    const all = lookups.lists.customers
    const intercompany = all.filter(
      (c) => c.linked_business_unit_id !== null
    ).length
    return {
      total: all.length,
      external: all.length - intercompany,
      intercompany,
    }
  }, [lookups.lists.customers])

  const columns: ColumnDef<Customer>[] = [
    {
      accessorKey: "name",
      header: "Customer",
      cell: ({ row }) => {
        const linked = row.original.linked_business_unit_id
          ? unitById.get(row.original.linked_business_unit_id)
          : undefined
        return (
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold">{row.original.name}</span>
            {linked && (
              <span className="text-xs text-muted-foreground">
                Linked PT: {linked.code} - {linked.name}
              </span>
            )}
          </div>
        )
      },
    },
    {
      id: "type",
      header: "Channel",
      cell: ({ row }) =>
        row.original.linked_business_unit_id !== null ? (
          <Badge variant="intercompany">Intercompany</Badge>
        ) : (
          <Badge variant="outline">External</Badge>
        ),
    },
    {
      id: "orders",
      header: () => <div className="text-right">Sales Orders</div>,
      cell: ({ row }) => {
        const stat = statsByCustomer.get(row.original.id)
        return (
          <div className="text-right tabular-nums">
            {stat ? stat.count.toLocaleString("en-US") : "0"}
          </div>
        )
      },
    },
    {
      id: "volume",
      header: () => <div className="text-right">Sales volume</div>,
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
      id: "created_at",
      header: "Added",
      cell: ({ row }) =>
        typeof row.original.created_at === "string"
          ? tanggal(row.original.created_at.slice(0, 10))
          : "-",
    },
    {
      id: "actions",
      header: () => <div className="text-right">Actions</div>,
      cell: ({ row }) => {
        const stat = statsByCustomer.get(row.original.id)
        if (!stat) return null
        return (
          <div className="flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenSalesOrder(stat.latestOrderId)}
            >
              Latest SO <ArrowUpRight aria-hidden data-icon="inline-end" />
            </Button>
          </div>
        )
      },
    },
  ]

  return (
    <>
      <ErrorMessage error={query.error} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Total customers
          </span>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {channelSummary.total.toLocaleString("en-US")}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            External buyers
          </span>
          <span className="text-2xl font-semibold tracking-tight text-primary tabular-nums">
            {channelSummary.external.toLocaleString("en-US")}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">
            Intercompany PTs
          </span>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {channelSummary.intercompany.toLocaleString("en-US")}
          </span>
        </div>
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Customers</CardTitle>
            <CardDescription>
              {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
              {query.data
                ? `${meta.total.toLocaleString("en-US")} ${meta.total === 1 ? "customer" : "customers"}`
                : "Customers for the active business unit"}
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-56">
                <InputGroupInput
                  type="search"
                  aria-label="Search customer name"
                  placeholder="Search customer…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search aria-hidden className="size-4 text-muted-foreground" />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter by channel"
                className="w-40"
                value={typeFilter}
                options={[
                  { value: "all", label: "All channels" },
                  { value: "external", label: "External" },
                  { value: "intercompany", label: "Intercompany" },
                ]}
                onChange={(value) => setTypeFilter(value || "all")}
              />
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch("")
                    setTypeFilter("all")
                  }}
                >
                  <X aria-hidden data-icon="inline-start" />
                  Clear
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
                      aria-label="Refresh customers"
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(query.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Refresh customers</TooltipContent>
              </Tooltip>
              {canCreate && (
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus aria-hidden data-icon="inline-start" />
                  New customer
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
              title={hasFilters ? "No matching customers" : "No customers yet"}
              description={
                hasFilters
                  ? "Try clearing your search or switching the channel filter."
                  : "Add external customers for this PT or convert an intercompany PO to register internal buyers automatically."
              }
              action={
                hasFilters ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch("")
                      setTypeFilter("all")
                    }}
                  >
                    Reset filters
                  </Button>
                ) : canCreate ? (
                  <Button onClick={() => setCreateOpen(true)}>
                    <Plus aria-hidden data-icon="inline-start" />
                    New customer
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
        open={createOpen}
        onOpenChange={setCreateOpen}
      />
    </>
  )
}
