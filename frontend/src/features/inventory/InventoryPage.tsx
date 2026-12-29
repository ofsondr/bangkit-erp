import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import {
  AlertTriangle,
  ArrowSwapHorizontal,
  History,
  Refresh,
  Search,
  Warehouse,
  X,
} from "reicon-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { tanggal, unitLabel } from "@/utils/format"
import { StockTransferDialog } from "./StockTransferDialog"
import {
  canTransferStock,
  formatQty,
  formatSignedQty,
  paginatedItems,
  paginatedMeta,
  parseNumeric,
  type StockBalance,
  type StockBalanceRow,
  type StockMovementKind,
  type StockMovementRow,
  useInventoryBalances,
  useInventoryItemLookup,
  useInventoryMovements,
} from "./queries"

const movementKindConfig: Record<
  StockMovementKind,
  {
    label: string
    badgeVariant: "success" | "warning" | "secondary" | "intercompany" | "outline"
    docPrefix: string
  }
> = {
  PO_RECEIPT: {
    label: "PO Receipt",
    badgeVariant: "success",
    docPrefix: "GR",
  },
  SO_DELIVERY: {
    label: "SO Delivery",
    badgeVariant: "warning",
    docPrefix: "DO",
  },
  SO_RETURN: {
    label: "SO Return",
    badgeVariant: "secondary",
    docPrefix: "RT",
  },
  TRANSFER_IN: {
    label: "Transfer In",
    badgeVariant: "intercompany",
    docPrefix: "TRF",
  },
  TRANSFER_OUT: {
    label: "Transfer Out",
    badgeVariant: "outline",
    docPrefix: "TRF",
  },
}

export function InventoryPage({
  unit,
  unitInfo,
  units,
  role,
}: {
  unit: number
  unitInfo?: BusinessUnit
  units: BusinessUnit[]
  role: Role
}) {
  const [tab, setTab] = useState<"balances" | "movements">("balances")
  const [balancePage, setBalancePage] = useState(1)
  const [movementPage, setMovementPage] = useState(1)

  const [balanceSearch, setBalanceSearch] = useState("")
  const [siteFilter, setSiteFilter] = useState("all")
  const [warehouseFilter, setWarehouseFilter] = useState("all")
  const [balanceStateFilter, setBalanceStateFilter] = useState("all")

  const [movementSearch, setMovementSearch] = useState("")
  const [movementKindFilter, setMovementKindFilter] = useState("all")
  const [movementSiteFilter, setMovementSiteFilter] = useState("all")

  const [transferOpen, setTransferOpen] = useState(false)
  const [transferPreset, setTransferPreset] = useState<StockBalance | null>(
    null
  )

  const balancesQuery = useInventoryBalances(unit, balancePage)
  const movementsQuery = useInventoryMovements(unit, movementPage)
  const itemLookup = useInventoryItemLookup(unit)

  const canTransfer = canTransferStock(role)

  const rawBalances = useMemo(
    () => paginatedItems(balancesQuery.data),
    [balancesQuery.data]
  )
  const balancesMeta = paginatedMeta(balancesQuery.data)

  const rawMovements = useMemo(
    () => paginatedItems(movementsQuery.data),
    [movementsQuery.data]
  )
  const movementsMeta = paginatedMeta(movementsQuery.data)

  const balanceRows = useMemo<StockBalanceRow[]>(
    () =>
      rawBalances.map((row) => ({
        ...row,
        id: `${row.site}::${row.warehouse}::${row.item_id}::${row.uom}`,
      })),
    [rawBalances]
  )

  const movementRows = useMemo<StockMovementRow[]>(
    () =>
      rawMovements.map((row, index) => ({
        ...row,
        id: `${row.kind}::${row.document_id}::${row.line_id}::${row.site}::${row.warehouse}::${index}`,
      })),
    [rawMovements]
  )

  const stats = useMemo(() => {
    const locations = new Set<string>()
    const items = new Set<number>()
    let positive = 0
    let negative = 0
    for (const row of rawBalances) {
      locations.add(`${row.site}/${row.warehouse}`)
      items.add(row.item_id)
      const val = parseNumeric(row.balance)
      if (val > 0) positive += 1
      else if (val < 0) negative += 1
    }
    return {
      locations: locations.size,
      items: items.size,
      positive,
      negative,
    }
  }, [rawBalances])

  const siteOptions = useMemo(() => {
    const sites = [...new Set(rawBalances.map((b) => b.site))].sort()
    return [
      { value: "all", label: "All sites" },
      ...sites.map((site) => ({ value: site, label: site })),
    ]
  }, [rawBalances])

  const warehouseOptions = useMemo(() => {
    const warehouses = [
      ...new Set(
        rawBalances
          .filter((b) => siteFilter === "all" || b.site === siteFilter)
          .map((b) => b.warehouse)
      ),
    ].sort()
    return [
      { value: "all", label: "All warehouses" },
      ...warehouses.map((wh) => ({ value: wh, label: wh })),
    ]
  }, [rawBalances, siteFilter])

  const movementSiteOptions = useMemo(() => {
    const sites = [...new Set(rawMovements.map((m) => m.site))].sort()
    return [
      { value: "all", label: "All sites" },
      ...sites.map((site) => ({ value: site, label: site })),
    ]
  }, [rawMovements])

  const filteredBalances = useMemo(() => {
    const term = balanceSearch.trim().toLowerCase()
    return balanceRows.filter((row) => {
      if (siteFilter !== "all" && row.site !== siteFilter) return false
      if (warehouseFilter !== "all" && row.warehouse !== warehouseFilter)
        return false
      const numeric = parseNumeric(row.balance)
      if (balanceStateFilter === "positive" && numeric <= 0) return false
      if (balanceStateFilter === "zero" && numeric !== 0) return false
      if (balanceStateFilter === "negative" && numeric >= 0) return false
      if (!term) return true
      const name = itemLookup.itemName(row.item_id).toLowerCase()
      const sku = (itemLookup.itemSku(row.item_id) ?? "").toLowerCase()
      return (
        name.includes(term) ||
        sku.includes(term) ||
        String(row.item_id).includes(term) ||
        row.site.toLowerCase().includes(term) ||
        row.warehouse.toLowerCase().includes(term) ||
        row.uom.toLowerCase().includes(term)
      )
    })
  }, [
    balanceRows,
    balanceSearch,
    siteFilter,
    warehouseFilter,
    balanceStateFilter,
    itemLookup,
  ])

  const filteredMovements = useMemo(() => {
    const term = movementSearch.trim().toLowerCase()
    return movementRows.filter((row) => {
      if (movementKindFilter !== "all" && row.kind !== movementKindFilter)
        return false
      if (movementSiteFilter !== "all" && row.site !== movementSiteFilter)
        return false
      if (!term) return true
      const name = itemLookup.itemName(row.item_id).toLowerCase()
      const sku = (itemLookup.itemSku(row.item_id) ?? "").toLowerCase()
      const meta = movementKindConfig[row.kind]
      const docRef = `${meta?.docPrefix ?? ""} #${row.document_id}`.toLowerCase()
      return (
        name.includes(term) ||
        sku.includes(term) ||
        String(row.item_id).includes(term) ||
        row.site.toLowerCase().includes(term) ||
        row.warehouse.toLowerCase().includes(term) ||
        docRef.includes(term) ||
        String(row.document_id).includes(term)
      )
    })
  }, [
    movementRows,
    movementSearch,
    movementKindFilter,
    movementSiteFilter,
    itemLookup,
  ])

  const hasBalanceFilters =
    Boolean(balanceSearch.trim()) ||
    siteFilter !== "all" ||
    warehouseFilter !== "all" ||
    balanceStateFilter !== "all"

  const hasMovementFilters =
    Boolean(movementSearch.trim()) ||
    movementKindFilter !== "all" ||
    movementSiteFilter !== "all"

  function openTransfer(preset: StockBalance | null = null) {
    setTransferPreset(preset)
    setTransferOpen(true)
  }

  function clearBalanceFilters() {
    setBalanceSearch("")
    setSiteFilter("all")
    setWarehouseFilter("all")
    setBalanceStateFilter("all")
  }

  function clearMovementFilters() {
    setMovementSearch("")
    setMovementKindFilter("all")
    setMovementSiteFilter("all")
  }

  const balanceColumns = useMemo<ColumnDef<StockBalanceRow>[]>(() => {
    const base: ColumnDef<StockBalanceRow>[] = [
      {
        id: "item",
        header: "Item",
        cell: ({ row }) => {
          const sku = itemLookup.itemSku(row.original.item_id)
          return (
            <div className="flex flex-col">
              <span className="font-semibold">
                {itemLookup.itemName(row.original.item_id)}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {sku ? `${sku} · ID #${row.original.item_id}` : `Item #${row.original.item_id}`}
              </span>
            </div>
          )
        },
      },
      {
        accessorKey: "site",
        header: "Site",
        cell: ({ row }) => (
          <Badge variant="outline" className="font-mono text-[11px]">
            {row.original.site}
          </Badge>
        ),
      },
      {
        accessorKey: "warehouse",
        header: "Warehouse",
        cell: ({ row }) => (
          <Badge variant="secondary" className="font-mono text-[11px]">
            {row.original.warehouse}
          </Badge>
        ),
      },
      {
        accessorKey: "uom",
        header: "UoM",
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {unitLabel(row.original.uom)}
          </span>
        ),
      },
      {
        accessorKey: "balance",
        header: () => <div className="text-right">Balance</div>,
        cell: ({ row }) => {
          const value = parseNumeric(row.original.balance)
          const isNegative = value < 0
          const isZero = value === 0
          return (
            <div className="flex items-center justify-end gap-2">
              {isNegative && <Badge variant="destructive">Negative</Badge>}
              <span
                className={cn(
                  "tabular-nums",
                  isNegative
                    ? "font-semibold text-destructive-ink"
                    : isZero
                      ? "text-muted-foreground"
                      : "font-semibold text-foreground"
                )}
              >
                {formatQty(row.original.balance)}
              </span>
            </div>
          )
        },
      },
    ]

    if (canTransfer) {
      base.push({
        id: "actions",
        header: () => <div className="text-right">Action</div>,
        cell: ({ row }) => {
          const available = parseNumeric(row.original.balance)
          return (
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="outline"
                disabled={available <= 0}
                onClick={() => openTransfer(row.original)}
              >
                <ArrowSwapHorizontal aria-hidden data-icon="inline-start" />
                Transfer
              </Button>
            </div>
          )
        },
      })
    }

    return base
  }, [itemLookup, canTransfer])

  const movementColumns = useMemo<ColumnDef<StockMovementRow>[]>(
    () => [
      {
        accessorKey: "movement_date",
        header: "Date",
        cell: ({ row }) => (
          <span className="tabular-nums">
            {tanggal(row.original.movement_date)}
          </span>
        ),
      },
      {
        accessorKey: "kind",
        header: "Movement type",
        cell: ({ row }) => {
          const meta = movementKindConfig[row.original.kind]
          return (
            <Badge variant={meta?.badgeVariant ?? "outline"}>
              {meta?.label ?? row.original.kind}
            </Badge>
          )
        },
      },
      {
        id: "location",
        header: "Location",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 font-mono text-xs">
            <span className="font-medium text-foreground">
              {row.original.site}
            </span>
            <span className="text-muted-foreground">/</span>
            <span className="text-muted-foreground">
              {row.original.warehouse}
            </span>
          </div>
        ),
      },
      {
        id: "item",
        header: "Item",
        cell: ({ row }) => {
          const sku = itemLookup.itemSku(row.original.item_id)
          return (
            <div className="flex flex-col">
              <span className="font-medium">
                {itemLookup.itemName(row.original.item_id)}
              </span>
              {sku && (
                <span className="text-xs text-muted-foreground">{sku}</span>
              )}
            </div>
          )
        },
      },
      {
        accessorKey: "qty",
        header: () => <div className="text-right">Quantity</div>,
        cell: ({ row }) => {
          const numeric = parseNumeric(row.original.qty)
          return (
            <div
              className={cn(
                "text-right font-semibold tabular-nums",
                numeric > 0
                  ? "text-success-foreground"
                  : numeric < 0
                    ? "text-destructive-ink"
                    : "text-muted-foreground"
              )}
            >
              {formatSignedQty(row.original.qty)} {unitLabel(row.original.uom)}
            </div>
          )
        },
      },
      {
        id: "document",
        header: "Document",
        cell: ({ row }) => {
          const meta = movementKindConfig[row.original.kind]
          const isTransfer =
            row.original.kind === "TRANSFER_IN" ||
            row.original.kind === "TRANSFER_OUT"
          return (
            <div className="flex flex-col tabular-nums">
              <span className="font-medium">
                {meta?.docPrefix ?? "DOC"} #{row.original.document_id}
              </span>
              {!isTransfer && (
                <span className="text-xs text-muted-foreground">
                  Line #{row.original.line_id}
                </span>
              )}
            </div>
          )
        },
      },
    ],
    [itemLookup]
  )

  return (
    <>
      <ErrorMessage error={balancesQuery.error ?? movementsQuery.error} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Active locations"
          value={
            balancesQuery.isPending
              ? "—"
              : stats.locations.toLocaleString("en-US")
          }
          hint={
            unitInfo
              ? `Site / warehouse pairs in ${unitInfo.code}`
              : "Site / warehouse pairs"
          }
        />
        <MetricCard
          label="Tracked items"
          value={
            balancesQuery.isPending ? "—" : stats.items.toLocaleString("en-US")
          }
          hint={`${balancesMeta.total.toLocaleString("en-US")} stock balance lines`}
        />
        <MetricCard
          label="Available stock lines"
          value={
            balancesQuery.isPending
              ? "—"
              : stats.positive.toLocaleString("en-US")
          }
          hint="Lines with balance greater than zero"
          tone="primary"
          active={tab === "balances" && balanceStateFilter === "positive"}
          onClick={() => {
            setTab("balances")
            setBalanceStateFilter((prev) =>
              prev === "positive" ? "all" : "positive"
            )
          }}
        />
        <MetricCard
          label="Negative balances"
          value={
            balancesQuery.isPending
              ? "—"
              : stats.negative.toLocaleString("en-US")
          }
          hint={
            stats.negative > 0
              ? "SO delivered before opening stock or receipt"
              : "No negative balances on this page"
          }
          tone={stats.negative > 0 ? "destructive" : "default"}
          active={tab === "balances" && balanceStateFilter === "negative"}
          onClick={() => {
            setTab("balances")
            setBalanceStateFilter((prev) =>
              prev === "negative" ? "all" : "negative"
            )
          }}
        />
      </div>

      {!balancesQuery.isPending && stats.negative > 0 && (
        <Alert variant="destructive">
          <AlertTriangle aria-hidden />
          <AlertTitle>
            {stats.negative} negative stock{" "}
            {stats.negative === 1 ? "balance" : "balances"} detected
          </AlertTitle>
          <AlertDescription>
            Negative balances are shown as-is when Sales Order deliveries are
            recorded before opening stock or Purchase Order receipts exist at
            that site and warehouse.
          </AlertDescription>
        </Alert>
      )}

      <Tabs
        value={tab}
        onValueChange={(value) =>
          setTab(value === "movements" ? "movements" : "balances")
        }
        className="gap-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList aria-label="Inventory views">
            <TabsTrigger value="balances">
              Stock balances
              {balancesQuery.data ? ` (${balancesMeta.total})` : ""}
            </TabsTrigger>
            <TabsTrigger value="movements">
              Movement history
              {movementsQuery.data ? ` (${movementsMeta.total})` : ""}
            </TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-2">
            {canTransfer ? (
              <Button onClick={() => openTransfer(null)}>
                <ArrowSwapHorizontal aria-hidden data-icon="inline-start" />
                Transfer stock
              </Button>
            ) : (
              <Badge variant="outline">View-only role</Badge>
            )}
          </div>
        </div>

        <TabsContent value="balances">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-1">
                <CardTitle>Stock balances</CardTitle>
                <CardDescription>
                  {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
                  Real-time balances calculated per site, warehouse, item, and
                  UoM.
                </CardDescription>
              </div>
              <CardAction>
                <div className="flex flex-wrap items-center gap-2">
                  <InputGroup className="w-56">
                    <InputGroupInput
                      type="search"
                      aria-label="Search item, SKU, site, or warehouse"
                      placeholder="Search item, site, warehouse…"
                      value={balanceSearch}
                      onChange={(event) => setBalanceSearch(event.target.value)}
                    />
                    <InputGroupAddon align="inline-end">
                      <Search
                        aria-hidden
                        className="size-4 text-muted-foreground"
                      />
                    </InputGroupAddon>
                  </InputGroup>
                  <OptionSelect
                    label="Filter by site"
                    className="w-36"
                    value={siteFilter}
                    options={siteOptions}
                    onChange={(value) => {
                      setSiteFilter(value || "all")
                      setWarehouseFilter("all")
                    }}
                  />
                  <OptionSelect
                    label="Filter by warehouse"
                    className="w-40"
                    value={warehouseFilter}
                    options={warehouseOptions}
                    onChange={(value) => setWarehouseFilter(value || "all")}
                  />
                  <OptionSelect
                    label="Filter by balance status"
                    className="w-36"
                    value={balanceStateFilter}
                    options={[
                      { value: "all", label: "All balances" },
                      { value: "positive", label: "Positive (> 0)" },
                      { value: "zero", label: "Zero (0)" },
                      { value: "negative", label: "Negative (< 0)" },
                    ]}
                    onChange={(value) => setBalanceStateFilter(value || "all")}
                  />
                  {hasBalanceFilters && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={clearBalanceFilters}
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
                          disabled={balancesQuery.isFetching}
                          onClick={() => void balancesQuery.refetch()}
                          aria-label="Refresh stock balances"
                        />
                      }
                    >
                      <Refresh
                        aria-hidden
                        className={cn(
                          balancesQuery.isFetching && "animate-spin"
                        )}
                      />
                    </TooltipTrigger>
                    <TooltipContent>Refresh stock balances</TooltipContent>
                  </Tooltip>
                </div>
              </CardAction>
            </CardHeader>
            <CardContent flush>
              <DataTable
                rows={filteredBalances}
                columns={balanceColumns}
                loading={balancesQuery.isPending}
              />
              {!balancesQuery.isPending && filteredBalances.length === 0 && (
                <EmptyState
                  icon={Warehouse}
                  title={
                    hasBalanceFilters
                      ? "No matching stock balances"
                      : "No stock balances yet"
                  }
                  description={
                    hasBalanceFilters
                      ? "Try clearing your search or location filters."
                      : "Balances appear automatically when Purchase Orders are received, Sales Orders are delivered, or stock is transferred."
                  }
                  action={
                    hasBalanceFilters ? (
                      <Button variant="outline" onClick={clearBalanceFilters}>
                        Reset filters
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </CardContent>
            {balancesMeta.last_page > 1 && (
              <CardFooter className="justify-between">
                <span className="text-xs text-muted-foreground tabular-nums">
                  Showing {filteredBalances.length} of {rawBalances.length} rows
                  on page {balancePage} ({balancesMeta.total} total)
                </span>
                <Pagination
                  page={balancePage}
                  lastPage={balancesMeta.last_page}
                  change={setBalancePage}
                />
              </CardFooter>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="movements">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-1">
                <CardTitle>Movement history</CardTitle>
                <CardDescription>
                  Signed inventory ledger derived from PO receipts, SO
                  deliveries, returns, and stock transfers.
                </CardDescription>
              </div>
              <CardAction>
                <div className="flex flex-wrap items-center gap-2">
                  <InputGroup className="w-56">
                    <InputGroupInput
                      type="search"
                      aria-label="Search item, location, or document"
                      placeholder="Search item, site, or doc #…"
                      value={movementSearch}
                      onChange={(event) =>
                        setMovementSearch(event.target.value)
                      }
                    />
                    <InputGroupAddon align="inline-end">
                      <Search
                        aria-hidden
                        className="size-4 text-muted-foreground"
                      />
                    </InputGroupAddon>
                  </InputGroup>
                  <OptionSelect
                    label="Filter by movement type"
                    className="w-40"
                    value={movementKindFilter}
                    options={[
                      { value: "all", label: "All types" },
                      { value: "PO_RECEIPT", label: "PO Receipt" },
                      { value: "SO_DELIVERY", label: "SO Delivery" },
                      { value: "SO_RETURN", label: "SO Return" },
                      { value: "TRANSFER_IN", label: "Transfer In" },
                      { value: "TRANSFER_OUT", label: "Transfer Out" },
                    ]}
                    onChange={(value) => setMovementKindFilter(value || "all")}
                  />
                  <OptionSelect
                    label="Filter by site"
                    className="w-36"
                    value={movementSiteFilter}
                    options={movementSiteOptions}
                    onChange={(value) => setMovementSiteFilter(value || "all")}
                  />
                  {hasMovementFilters && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={clearMovementFilters}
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
                          disabled={movementsQuery.isFetching}
                          onClick={() => void movementsQuery.refetch()}
                          aria-label="Refresh movement history"
                        />
                      }
                    >
                      <Refresh
                        aria-hidden
                        className={cn(
                          movementsQuery.isFetching && "animate-spin"
                        )}
                      />
                    </TooltipTrigger>
                    <TooltipContent>Refresh movement history</TooltipContent>
                  </Tooltip>
                </div>
              </CardAction>
            </CardHeader>
            <CardContent flush>
              <DataTable
                rows={filteredMovements}
                columns={movementColumns}
                loading={movementsQuery.isPending}
              />
              {!movementsQuery.isPending && filteredMovements.length === 0 && (
                <EmptyState
                  icon={History}
                  title={
                    hasMovementFilters
                      ? "No matching movements"
                      : "No stock movements recorded"
                  }
                  description={
                    hasMovementFilters
                      ? "Try clearing your search or movement type filter."
                      : "Stock movements will appear here as goods receipts, deliveries, returns, and transfers are posted."
                  }
                  action={
                    hasMovementFilters ? (
                      <Button variant="outline" onClick={clearMovementFilters}>
                        Reset filters
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </CardContent>
            {movementsMeta.last_page > 1 && (
              <CardFooter className="justify-between">
                <span className="text-xs text-muted-foreground tabular-nums">
                  Showing {filteredMovements.length} of {rawMovements.length}{" "}
                  rows on page {movementPage} ({movementsMeta.total} total)
                </span>
                <Pagination
                  page={movementPage}
                  lastPage={movementsMeta.last_page}
                  change={setMovementPage}
                />
              </CardFooter>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {canTransfer && (
        <StockTransferDialog
          unit={unit}
          unitInfo={unitInfo}
          units={units}
          role={role}
          open={transferOpen}
          onOpenChange={setTransferOpen}
          balances={rawBalances}
          masterItems={itemLookup.items}
          itemName={itemLookup.itemName}
          presetBalance={transferPreset}
        />
      )}
    </>
  )
}
