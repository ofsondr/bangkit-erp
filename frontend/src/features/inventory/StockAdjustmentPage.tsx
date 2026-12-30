import { lazy, Suspense, useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import {
  ClipboardCheck,
  Plus,
  Refresh,
  Search,
  Warehouse,
  X,
} from "@/components/icons"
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
import { MetricCard } from "@/components/layout/MetricCard"
import { OptionSelect } from "@/components/layout/OptionSelect"
import type { BusinessUnit, Role } from "@/lib/session"
import { cn } from "@/lib/utils"
import { formatCodeLabel, unitLabel } from "@/utils/format"
import {
  canAdjustStock,
  formatAuditUser,
  formatInventoryLocation,
  formatInventoryTimestamp,
  formatQty,
  formatSignedQty,
  paginatedItems,
  paginatedMeta,
  parseNumeric,
  type StockAdjustment,
  type StockAdjustmentType,
  useInventoryBalances,
  useInventoryItemLookup,
  useStockAdjustments,
} from "./queries"

const StockAdjustmentDialog = lazy(() =>
  import("./StockAdjustmentDialog").then((module) => ({
    default: module.StockAdjustmentDialog,
  }))
)

const adjustmentTypeConfig: Record<
  StockAdjustmentType,
  {
    label: string
    badgeVariant: "info" | "success" | "destructive"
  }
> = {
  OPENING_BALANCE: {
    label: "Saldo Awal",
    badgeVariant: "info",
  },
  ADJUSTMENT_IN: {
    label: "Tambah",
    badgeVariant: "success",
  },
  ADJUSTMENT_OUT: {
    label: "Kurang",
    badgeVariant: "destructive",
  },
}

export function StockAdjustmentPage({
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
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [siteFilter, setSiteFilter] = useState("all")

  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogDefaultType, setDialogDefaultType] =
    useState<StockAdjustmentType>("OPENING_BALANCE")

  const canAdjust = canAdjustStock(role)

  const adjustmentsQuery = useStockAdjustments(unit, {
    page,
    type: typeFilter,
    site: siteFilter,
    search,
  })
  const balancesQuery = useInventoryBalances(unit, 1)
  const itemLookup = useInventoryItemLookup(unit)

  const rows = useMemo(
    () => paginatedItems(adjustmentsQuery.data),
    [adjustmentsQuery.data]
  )
  const meta = paginatedMeta(adjustmentsQuery.data)
  const summary = adjustmentsQuery.data?.summary
  const rawBalances = useMemo(
    () => paginatedItems(balancesQuery.data),
    [balancesQuery.data]
  )

  const siteOptions = useMemo(() => {
    const sites = new Set<string>()
    for (const row of rows) {
      if (row.site) sites.add(row.site)
    }
    for (const balance of rawBalances) {
      if (balance.site) sites.add(balance.site)
    }
    return [
      { value: "all", label: "Semua site" },
      ...[...sites].sort().map((site) => ({
        value: site,
        label: formatCodeLabel(site),
      })),
    ]
  }, [rows, rawBalances])

  const hasFilters =
    Boolean(search.trim()) || typeFilter !== "all" || siteFilter !== "all"

  function openAdjustmentDialog(type: StockAdjustmentType) {
    setDialogDefaultType(type)
    setDialogOpen(true)
  }

  function clearFilters() {
    setSearch("")
    setTypeFilter("all")
    setSiteFilter("all")
    setPage(1)
  }

  const columns = useMemo<ColumnDef<StockAdjustment>[]>(() => {
    const showTypeColumn = typeFilter === "all"
    const cols: ColumnDef<StockAdjustment>[] = [
      {
        id: "time",
        header: "Tanggal",
        cell: ({ row }) => {
          const timestamp = formatInventoryTimestamp(
            row.original.date,
            row.original.created_at
          )
          return (
            <span
              className="whitespace-nowrap font-medium text-ink-strong tabular-nums"
              title={timestamp.title}
            >
              {timestamp.label}
            </span>
          )
        },
      },
    ]

    if (showTypeColumn) {
      cols.push({
        accessorKey: "type",
        header: "Jenis",
        cell: ({ row }) => {
          const cfg = adjustmentTypeConfig[row.original.type]
          return (
            <Badge variant={cfg?.badgeVariant ?? "outline"}>
              {cfg?.label ?? formatCodeLabel(row.original.type)}
            </Badge>
          )
        },
      })
    }

    cols.push(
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
              <span className="font-medium text-ink-strong">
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
          const sku = row.original.sku?.trim()
          const showSku =
            Boolean(sku) &&
            sku.toLowerCase() !== row.original.item_name.trim().toLowerCase()
          return (
            <div className="flex max-w-52 flex-col">
              <span
                className="truncate font-medium text-ink-strong"
                title={row.original.item_name}
              >
                {row.original.item_name}
              </span>
              {showSku && (
                <span className="truncate text-xs leading-4 text-muted-foreground tabular-nums">
                  {sku}
                </span>
              )}
            </div>
          )
        },
      },
      {
        accessorKey: "qty",
        header: () => <div className="text-right">Perubahan</div>,
        cell: ({ row }) => {
          const numeric = parseNumeric(row.original.qty)
          return (
            <div
              className={cn(
                "text-right font-semibold whitespace-nowrap tabular-nums",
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
        id: "balance_change",
        header: () => <div className="text-right">Sebelum → Sesudah</div>,
        cell: ({ row }) => (
          <div className="text-right text-sm leading-5 whitespace-nowrap tabular-nums">
            <span className="text-muted-foreground">
              {formatQty(row.original.before_balance)}
            </span>
            <span className="px-1 text-muted-foreground" aria-hidden>
              →
            </span>
            <span className="font-semibold text-ink-strong">
              {formatQty(row.original.after_balance)}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "reason",
        header: "Alasan",
        cell: ({ row }) => {
          const reason = row.original.reason?.trim() || "-"
          return (
            <p
              className="line-clamp-2 min-w-48 max-w-64 text-xs leading-4 whitespace-normal text-foreground"
              title={reason !== "-" ? reason : undefined}
            >
              {reason}
            </p>
          )
        },
      },
      {
        id: "audit_user",
        header: "Dicatat Oleh",
        cell: ({ row }) => {
          const auditUser = formatAuditUser(
            row.original.created_by_name,
            row.original.created_by_role
          )
          return (
            <span
              className="block max-w-36 truncate text-sm leading-5 font-medium text-ink-strong"
              title={auditUser.title}
            >
              {auditUser.label}
            </span>
          )
        },
      }
    )

    return cols
  }, [typeFilter])

  return (
    <>
      <ErrorMessage error={adjustmentsQuery.error ?? balancesQuery.error} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total catatan"
          loading={adjustmentsQuery.isPending}
          value={(summary?.total_count ?? meta.total).toLocaleString("id-ID")}
          hint={
            unitInfo
              ? `Riwayat saldo awal & adjustment di ${unitInfo.code}`
              : "Riwayat saldo awal & adjustment"
          }
          active={typeFilter === "all"}
          onClick={() => {
            setTypeFilter("all")
            setPage(1)
          }}
        />
        <MetricCard
          label="Saldo awal"
          loading={adjustmentsQuery.isPending}
          value={(summary?.opening_balance_count ?? 0).toLocaleString("id-ID")}
          hint="Inisialisasi stok awal gudang"
          tone="primary"
          active={typeFilter === "OPENING_BALANCE"}
          onClick={() => {
            setTypeFilter((prev) =>
              prev === "OPENING_BALANCE" ? "all" : "OPENING_BALANCE"
            )
            setPage(1)
          }}
        />
        <MetricCard
          label="Penyesuaian tambah (+)"
          loading={adjustmentsQuery.isPending}
          value={(summary?.adjustment_in_count ?? 0).toLocaleString("id-ID")}
          hint={summary?.by_uom.map((row) => `${formatQty(row.total_in_qty)} ${unitLabel(row.uom)}`).join(", ") || "0"}
          active={typeFilter === "ADJUSTMENT_IN"}
          onClick={() => {
            setTypeFilter((prev) =>
              prev === "ADJUSTMENT_IN" ? "all" : "ADJUSTMENT_IN"
            )
            setPage(1)
          }}
        />
        <MetricCard
          label="Penyesuaian kurang (-)"
          loading={adjustmentsQuery.isPending}
          value={(summary?.adjustment_out_count ?? 0).toLocaleString("id-ID")}
          hint={summary?.by_uom.map((row) => `${formatQty(row.total_out_qty)} ${unitLabel(row.uom)}`).join(", ") || "0"}
          tone={
            (summary?.adjustment_out_count ?? 0) > 0 ? "destructive" : "default"
          }
          active={typeFilter === "ADJUSTMENT_OUT"}
          onClick={() => {
            setTypeFilter((prev) =>
              prev === "ADJUSTMENT_OUT" ? "all" : "ADJUSTMENT_OUT"
            )
            setPage(1)
          }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm leading-5 text-muted-foreground">
          Setiap pencatatan otomatis memperbarui saldo gudang, tercatat di{" "}
          <span className="font-medium text-foreground">Riwayat Mutasi</span>,
          dan tersimpan di jejak audit.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {canAdjust ? (
            <>
              <Button
                variant="outline"
                onClick={() => openAdjustmentDialog("ADJUSTMENT_OUT")}
              >
                Kurangi Stok (-)
              </Button>
              <Button
                variant="outline"
                onClick={() => openAdjustmentDialog("ADJUSTMENT_IN")}
              >
                Tambah Stok (+)
              </Button>
              <Button onClick={() => openAdjustmentDialog("OPENING_BALANCE")}>
                <Plus aria-hidden data-icon="inline-start" />
                Catat Saldo Awal / Adjustment
              </Button>
            </>
          ) : (
            <Badge variant="outline">Akses lihat saja</Badge>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Riwayat saldo awal & penyesuaian stok</CardTitle>
            <CardDescription>
              {unitInfo ? `${unitInfo.code} - ${unitInfo.name} · ` : ""}
              Catatan lengkap per PT, site, gudang, item, satuan, alasan wajib,
              serta audit pengguna dan waktu.
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-full sm:w-56">
                <InputGroupInput
                  type="search"
                  aria-label="Cari item, SKU, lokasi, alasan, atau pencatat"
                  placeholder="Cari item, alasan, pencatat…"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setPage(1)
                  }}
                />
                <InputGroupAddon align="inline-end">
                  <Search
                    aria-hidden
                    className="size-4 text-muted-foreground"
                  />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter berdasarkan jenis"
                className="w-40"
                value={typeFilter}
                options={[
                  { value: "all", label: "Semua jenis" },
                  { value: "OPENING_BALANCE", label: "Saldo Awal" },
                  { value: "ADJUSTMENT_IN", label: "Penyesuaian (+)" },
                  { value: "ADJUSTMENT_OUT", label: "Penyesuaian (-)" },
                ]}
                onChange={(value) => {
                  setTypeFilter(value || "all")
                  setPage(1)
                }}
              />
              <OptionSelect
                label="Filter berdasarkan site"
                className="w-36"
                value={siteFilter}
                options={siteOptions}
                onChange={(value) => {
                  setSiteFilter(value || "all")
                  setPage(1)
                }}
              />
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                >
                  <X aria-hidden data-icon="inline-start" />
                  Hapus
                </Button>
              )}
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      size="icon"
                      variant="outline"
                      disabled={adjustmentsQuery.isFetching}
                      onClick={() => void adjustmentsQuery.refetch()}
                      aria-label="Muat ulang riwayat penyesuaian stok"
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(adjustmentsQuery.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Muat ulang riwayat</TooltipContent>
              </Tooltip>
            </div>
          </CardAction>
        </CardHeader>
        <CardContent flush>
          <DataTable
            compact
            rows={rows}
            columns={columns}
            loading={adjustmentsQuery.isPending}
          />
          {!adjustmentsQuery.isPending && rows.length === 0 && (
            <EmptyState
              icon={hasFilters ? Warehouse : ClipboardCheck}
              title={
                hasFilters
                  ? "Tidak ada catatan penyesuaian yang cocok"
                  : "Belum ada saldo awal atau penyesuaian stok"
              }
              description={
                hasFilters
                  ? "Coba ubah kata kunci pencarian atau reset filter jenis dan site."
                  : "Catat saldo awal gudang atau penyesuaian masuk/keluar agar posisi stok selalu akurat."
              }
              action={
                hasFilters ? (
                  <Button variant="outline" onClick={clearFilters}>
                    Reset filter
                  </Button>
                ) : canAdjust ? (
                  <Button
                    onClick={() => openAdjustmentDialog("OPENING_BALANCE")}
                  >
                    <Plus aria-hidden data-icon="inline-start" />
                    Catat Saldo Awal Pertama
                  </Button>
                ) : undefined
              }
            />
          )}
        </CardContent>
        {meta.last_page > 1 && (
          <CardFooter className="justify-between py-3">
            <span className="text-xs leading-4 text-muted-foreground tabular-nums">
              Menampilkan {rows.length} catatan di halaman {page} (total{" "}
              {meta.total})
            </span>
            <Pagination
              page={page}
              lastPage={meta.last_page}
              change={setPage}
            />
          </CardFooter>
        )}
      </Card>

      {canAdjust && dialogOpen && (
        <Suspense fallback={null}>
          <StockAdjustmentDialog
            unit={unit}
            unitInfo={unitInfo}
            units={units}
            role={role}
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            balances={rawBalances}
            masterItems={itemLookup.items}
            itemName={itemLookup.itemName}
            defaultType={dialogDefaultType}
          />
        </Suspense>
      )}
    </>
  )
}
