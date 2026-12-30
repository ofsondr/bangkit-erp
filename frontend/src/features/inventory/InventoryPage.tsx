import { lazy, Suspense, useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import {
  AlertTriangle,
  ArrowSwapHorizontal,
  ClipboardCheck,
  History,
  Refresh,
  Search,
  Warehouse,
  X,
} from "@/components/icons"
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
import { WorkspaceLoading } from "@/components/layout/WorkspaceLoading"
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { formatCodeLabel, unitLabel } from "@/utils/format"
const InventoryCharts = lazy(() =>
  import("./InventoryCharts").then((module) => ({
    default: module.InventoryCharts,
  }))
)
const StockTransferDialog = lazy(() =>
  import("./StockTransferDialog").then((module) => ({
    default: module.StockTransferDialog,
  }))
)
const StockAdjustmentDialog = lazy(() =>
  import("./StockAdjustmentDialog").then((module) => ({
    default: module.StockAdjustmentDialog,
  }))
)
import {
  canAdjustStock,
  canTransferStock,
  formatInventoryLocation,
  formatInventoryTimestamp,
  formatQty,
  formatSignedQty,
  paginatedItems,
  paginatedMeta,
  parseNumeric,
  type StockAdjustmentType,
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
    badgeVariant:
      | "success"
      | "warning"
      | "secondary"
      | "intercompany"
      | "outline"
      | "info"
      | "destructive"
    docPrefix: string
  }
> = {
  PO_RECEIPT: {
    label: "Penerimaan PO",
    badgeVariant: "success",
    docPrefix: "GR",
  },
  SO_DELIVERY: {
    label: "Pengiriman SO",
    badgeVariant: "warning",
    docPrefix: "DO",
  },
  SO_RETURN: {
    label: "Retur SO",
    badgeVariant: "secondary",
    docPrefix: "RT",
  },
  TRANSFER_IN: {
    label: "Transfer Masuk",
    badgeVariant: "intercompany",
    docPrefix: "TRF",
  },
  TRANSFER_OUT: {
    label: "Transfer Keluar",
    badgeVariant: "outline",
    docPrefix: "TRF",
  },
  OPENING_BALANCE: {
    label: "Saldo Awal",
    badgeVariant: "info",
    docPrefix: "SA",
  },
  ADJUSTMENT_IN: {
    label: "Penyesuaian (+)",
    badgeVariant: "success",
    docPrefix: "ADJ",
  },
  ADJUSTMENT_OUT: {
    label: "Penyesuaian (-)",
    badgeVariant: "destructive",
    docPrefix: "ADJ",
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
  const [tab, setTab] = useState<"balances" | "movements" | "analytics">("balances")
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

  const [adjustmentOpen, setAdjustmentOpen] = useState(false)
  const [adjustmentPreset, setAdjustmentPreset] = useState<StockBalance | null>(
    null
  )
  const [adjustmentDefaultType, setAdjustmentDefaultType] =
    useState<StockAdjustmentType>("OPENING_BALANCE")

  const balancesQuery = useInventoryBalances(unit, balancePage)
  const movementsQuery = useInventoryMovements(unit, movementPage)
  const itemLookup = useInventoryItemLookup(unit)

  const canTransfer = canTransferStock(role)
  const canAdjust = canAdjustStock(role)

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
      { value: "all", label: "Semua site" },
      ...sites.map((site) => ({ value: site, label: formatCodeLabel(site) })),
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
      { value: "all", label: "Semua gudang" },
      ...warehouses.map((wh) => ({ value: wh, label: formatCodeLabel(wh) })),
    ]
  }, [rawBalances, siteFilter])

  const movementSiteOptions = useMemo(() => {
    const sites = [...new Set(rawMovements.map((m) => m.site))].sort()
    return [
      { value: "all", label: "Semua site" },
      ...sites.map((site) => ({ value: site, label: formatCodeLabel(site) })),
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
        formatCodeLabel(row.site).toLowerCase().includes(term) ||
        formatCodeLabel(row.warehouse).toLowerCase().includes(term) ||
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
        formatCodeLabel(row.site).toLowerCase().includes(term) ||
        formatCodeLabel(row.warehouse).toLowerCase().includes(term) ||
        docRef.includes(term) ||
        String(row.document_id).includes(term) ||
        (row.reason ?? "").toLowerCase().includes(term) ||
        (row.created_by_name ?? "").toLowerCase().includes(term)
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

  function openAdjustment(
    preset: StockBalance | null = null,
    defaultType: StockAdjustmentType = preset ? "ADJUSTMENT_IN" : "OPENING_BALANCE"
  ) {
    setAdjustmentPreset(preset)
    setAdjustmentDefaultType(defaultType)
    setAdjustmentOpen(true)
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
              {sku && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {sku}
                </span>
              )}
            </div>
          )
        },
      },
      {
        id: "location",
        header: "Site / Gudang",
        cell: ({ row }) => {
          const location = formatInventoryLocation(
            row.original.site,
            row.original.warehouse
          )
          return (
            <div
              className="max-w-44 truncate text-sm leading-5 tabular-nums"
              title={location.title}
            >
              <span className="font-medium text-foreground">
                {location.primary}
              </span>
              {location.secondary && (
                <>
                  <span className="px-1 text-muted-foreground">/</span>
                  <span className="text-muted-foreground">
                    {location.secondary}
                  </span>
                </>
              )}
            </div>
          )
        },
      },
      {
        accessorKey: "balance",
        header: () => <div className="text-right">Saldo Fisik</div>,
        cell: ({ row }) => {
          const value = parseNumeric(row.original.balance)
          const reserved = parseNumeric(row.original.reserved_qty)
          const available =
            row.original.available_qty !== undefined
              ? parseNumeric(row.original.available_qty)
              : value
          const isNegative = value < 0
          const isZero = value === 0
          return (
            <div className="flex flex-col items-end gap-0.5 whitespace-nowrap">
              <div className="flex items-center justify-end gap-2">
                {isNegative && <Badge variant="destructive">Negatif</Badge>}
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
                  {formatQty(row.original.balance)} {unitLabel(row.original.uom)}
                </span>
              </div>
              {reserved > 0 && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  Reservasi {formatQty(reserved)} · Tersedia{" "}
                  {formatQty(available)} {unitLabel(row.original.uom)}
                </span>
              )}
            </div>
          )
        },
      },
    ]

    if (canTransfer || canAdjust) {
      base.push({
        id: "actions",
        header: () => <div className="text-right">Aksi</div>,
        cell: ({ row }) => {
          const available = parseNumeric(row.original.balance)
          return (
            <div className="flex justify-end gap-2">
              {canAdjust && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openAdjustment(row.original, "ADJUSTMENT_IN")}
                >
                  <ClipboardCheck aria-hidden data-icon="inline-start" />
                  Sesuaikan
                </Button>
              )}
              {canTransfer && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={available <= 0}
                  onClick={() => openTransfer(row.original)}
                >
                  <ArrowSwapHorizontal aria-hidden data-icon="inline-start" />
                  Transfer
                </Button>
              )}
            </div>
          )
        },
      })
    }

    return base
  }, [itemLookup, canTransfer, canAdjust])

  const movementColumns = useMemo<ColumnDef<StockMovementRow>[]>(
    () => [
      {
        accessorKey: "movement_date",
        header: "Tanggal",
        cell: ({ row }) => {
          const timestamp = formatInventoryTimestamp(
            row.original.movement_date,
            row.original.recorded_at
          )
          return (
            <span
              className="whitespace-nowrap tabular-nums"
              title={timestamp.title}
            >
              {timestamp.label}
            </span>
          )
        },
      },
      {
        accessorKey: "kind",
        header: "Jenis Mutasi",
        cell: ({ row }) => {
          const meta = movementKindConfig[row.original.kind]
          return (
            <Badge variant={meta?.badgeVariant ?? "outline"}>
              {meta?.label ?? formatCodeLabel(row.original.kind)}
            </Badge>
          )
        },
      },
      {
        id: "location",
        header: "Site / Gudang",
        cell: ({ row }) => {
          const location = formatInventoryLocation(
            row.original.site,
            row.original.warehouse
          )
          return (
            <div
              className="max-w-44 truncate text-sm leading-5 tabular-nums"
              title={location.title}
            >
              <span className="font-medium text-foreground">
                {location.primary}
              </span>
              {location.secondary && (
                <>
                  <span className="px-1 text-muted-foreground">/</span>
                  <span className="text-muted-foreground">
                    {location.secondary}
                  </span>
                </>
              )}
            </div>
          )
        },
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
        header: () => <div className="text-right">Jumlah</div>,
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
        header: "Dokumen & Keterangan",
        cell: ({ row }) => {
          const meta = movementKindConfig[row.original.kind]
          return (
            <div className="flex max-w-xs flex-col gap-0.5">
              <span className="font-medium tabular-nums">
                {meta?.docPrefix ?? "DOC"} #{row.original.document_id}
              </span>
              {row.original.reason && (
                <span className="text-xs leading-4 whitespace-normal text-foreground">
                  {row.original.reason}
                </span>
              )}
              {row.original.created_by_name && (
                <span className="text-xs leading-4 text-muted-foreground">
                  Oleh {row.original.created_by_name}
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Lokasi aktif"
          loading={balancesQuery.isPending}
          value={stats.locations.toLocaleString("id-ID")}
          hint={
            unitInfo
              ? `Pasangan site / gudang di ${unitInfo.code}`
              : "Pasangan site / gudang"
          }
        />
        <MetricCard
          label="Item terlacak"
          loading={balancesQuery.isPending}
          value={stats.items.toLocaleString("id-ID")}
          hint={`${balancesMeta.total.toLocaleString("id-ID")} baris saldo stok`}
        />
        <MetricCard
          label="Baris stok tersedia"
          loading={balancesQuery.isPending}
          value={stats.positive.toLocaleString("id-ID")}
          hint="Baris dengan saldo lebih dari nol"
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
          label="Saldo negatif"
          loading={balancesQuery.isPending}
          value={stats.negative.toLocaleString("id-ID")}
          hint={
            stats.negative > 0
              ? "SO dikirim sebelum stok awal atau penerimaan PO"
              : "Tidak ada saldo negatif di halaman ini"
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
            Terdeteksi {stats.negative} saldo stok negatif
          </AlertTitle>
          <AlertDescription>
            Saldo negatif ditampilkan apa adanya ketika pengiriman Sales Order
            dicatat sebelum stok awal atau penerimaan Purchase Order tersedia di
            site dan gudang tersebut.
          </AlertDescription>
        </Alert>
      )}

      <Tabs
        value={tab}
        onValueChange={(value) =>
          setTab(value === "movements" ? "movements" : value === "analytics" ? "analytics" : "balances")
        }
        className="gap-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList aria-label="Tampilan inventaris">
            <TabsTrigger value="balances">
              Saldo Stok
              {balancesQuery.data ? ` (${balancesMeta.total})` : ""}
            </TabsTrigger>
            <TabsTrigger value="movements">
              Riwayat Mutasi
              {movementsQuery.data ? ` (${movementsMeta.total})` : ""}
            </TabsTrigger>
            <TabsTrigger value="analytics">Grafik Stok</TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-2">
            {canAdjust && (
              <Button
                variant="outline"
                onClick={() => openAdjustment(null, "OPENING_BALANCE")}
              >
                <ClipboardCheck aria-hidden data-icon="inline-start" />
                Saldo Awal / Penyesuaian
              </Button>
            )}
            {canTransfer ? (
              <Button onClick={() => openTransfer(null)}>
                <ArrowSwapHorizontal aria-hidden data-icon="inline-start" />
                Transfer Stok
              </Button>
            ) : !canAdjust ? (
              <Badge variant="outline">Akses lihat saja</Badge>
            ) : null}
          </div>
        </div>

        <TabsContent value="balances">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-1">
                <CardTitle>Saldo stok</CardTitle>
                <CardDescription>
                  {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
                  Saldo real-time per site, gudang, item, dan satuan.
                </CardDescription>
              </div>
              <CardAction>
                <div className="flex flex-wrap items-center gap-2">
                  <InputGroup className="w-60">
                    <InputGroupInput
                      type="search"
                      aria-label="Cari item, SKU, site, atau gudang"
                      placeholder="Cari item, site, gudang…"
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
                    label="Filter berdasarkan site"
                    className="w-36"
                    value={siteFilter}
                    options={siteOptions}
                    onChange={(value) => {
                      setSiteFilter(value || "all")
                      setWarehouseFilter("all")
                    }}
                  />
                  <OptionSelect
                    label="Filter berdasarkan gudang"
                    className="w-40"
                    value={warehouseFilter}
                    options={warehouseOptions}
                    onChange={(value) => setWarehouseFilter(value || "all")}
                  />
                  <OptionSelect
                    label="Filter berdasarkan status saldo"
                    className="w-36"
                    value={balanceStateFilter}
                    options={[
                      { value: "all", label: "Semua saldo" },
                      { value: "positive", label: "Positif (> 0)" },
                      { value: "zero", label: "Nol (0)" },
                      { value: "negative", label: "Negatif (< 0)" },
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
                      Reset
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
                          aria-label="Muat ulang saldo stok"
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
                    <TooltipContent>Muat ulang saldo stok</TooltipContent>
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
                      ? "Tidak ada saldo stok yang cocok"
                      : "Belum ada saldo stok"
                  }
                  description={
                    hasBalanceFilters
                      ? "Coba hapus pencarian atau filter lokasi."
                      : "Saldo akan muncul otomatis saat saldo awal, penyesuaian, penerimaan PO, pengiriman SO, atau transfer stok dicatat."
                  }
                  action={
                    hasBalanceFilters ? (
                      <Button variant="outline" onClick={clearBalanceFilters}>
                        Reset filter
                      </Button>
                    ) : canAdjust ? (
                      <Button
                        onClick={() => openAdjustment(null, "OPENING_BALANCE")}
                      >
                        <ClipboardCheck aria-hidden data-icon="inline-start" />
                        Catat Saldo Awal
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </CardContent>
            {balancesMeta.last_page > 1 && (
              <CardFooter className="justify-between">
                <span className="text-xs text-muted-foreground tabular-nums">
                  Menampilkan {filteredBalances.length} dari{" "}
                  {rawBalances.length} baris di halaman {balancePage} (total{" "}
                  {balancesMeta.total})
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
                <CardTitle>Riwayat mutasi</CardTitle>
                <CardDescription>
                  Catatan mutasi stok (+/-) dari saldo awal, penyesuaian,
                  penerimaan PO, pengiriman SO, retur, dan transfer stok.
                </CardDescription>
              </div>
              <CardAction>
                <div className="flex flex-wrap items-center gap-2">
                  <InputGroup className="w-64">
                    <InputGroupInput
                      type="search"
                      aria-label="Cari item, lokasi, alasan, atau dokumen"
                      placeholder="Cari item, alasan, no. dok…"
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
                    label="Filter berdasarkan jenis mutasi"
                    className="w-44"
                    value={movementKindFilter}
                    options={[
                      { value: "all", label: "Semua jenis" },
                      { value: "OPENING_BALANCE", label: "Saldo Awal" },
                      { value: "ADJUSTMENT_IN", label: "Penyesuaian (+)" },
                      { value: "ADJUSTMENT_OUT", label: "Penyesuaian (-)" },
                      { value: "PO_RECEIPT", label: "Penerimaan PO" },
                      { value: "SO_DELIVERY", label: "Pengiriman SO" },
                      { value: "SO_RETURN", label: "Retur SO" },
                      { value: "TRANSFER_IN", label: "Transfer Masuk" },
                      { value: "TRANSFER_OUT", label: "Transfer Keluar" },
                    ]}
                    onChange={(value) => setMovementKindFilter(value || "all")}
                  />
                  <OptionSelect
                    label="Filter berdasarkan site"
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
                      Reset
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
                          aria-label="Muat ulang riwayat mutasi"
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
                    <TooltipContent>Muat ulang riwayat mutasi</TooltipContent>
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
                      ? "Tidak ada mutasi yang cocok"
                      : "Belum ada mutasi stok tercatat"
                  }
                  description={
                    hasMovementFilters
                      ? "Coba hapus pencarian atau filter jenis mutasi."
                      : "Mutasi stok akan muncul di sini saat saldo awal, penyesuaian, penerimaan barang, pengiriman, retur, dan transfer dicatat."
                  }
                  action={
                    hasMovementFilters ? (
                      <Button variant="outline" onClick={clearMovementFilters}>
                        Reset filter
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </CardContent>
            {movementsMeta.last_page > 1 && (
              <CardFooter className="justify-between">
                <span className="text-xs text-muted-foreground tabular-nums">
                  Menampilkan {filteredMovements.length} dari{" "}
                  {rawMovements.length} baris di halaman {movementPage} (total{" "}
                  {movementsMeta.total})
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
        <TabsContent value="analytics">
          <Suspense
            fallback={
              <WorkspaceLoading
                variant="chart"
                label="Memuat visualisasi grafik stok gudang…"
              />
            }
          >
            <InventoryCharts unit={unit} unitInfo={unitInfo} />
          </Suspense>
        </TabsContent>
      </Tabs>

      {canTransfer && transferOpen && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}

      {canAdjust && adjustmentOpen && (
        <Suspense fallback={null}>
          <StockAdjustmentDialog
            unit={unit}
            unitInfo={unitInfo}
            units={units}
            role={role}
            open={adjustmentOpen}
            onOpenChange={setAdjustmentOpen}
            balances={rawBalances}
            masterItems={itemLookup.items}
            itemName={itemLookup.itemName}
            presetBalance={adjustmentPreset}
            defaultType={adjustmentDefaultType}
          />
        </Suspense>
      )}
    </>
  )
}
