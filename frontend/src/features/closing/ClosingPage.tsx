import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import {
  AngleLeft,
  AngleRight,
  BookOpen,
  CalendarCheck,
  InfoCircle,
  Refresh,
  Search,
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
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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
import type { BusinessUnit } from "@/lib/session"
import { cn } from "@/lib/utils"
import { rupiah, tanggal, today } from "@/utils/format"
import { centsToDecimal, toCents } from "@/features/o2c/queries"
import {
  type ClosingEntryKind,
  type ClosingEntryRow,
  paginatedItems,
  paginatedMeta,
  useClosingReport,
} from "@/features/inventory/queries"

const MONTHS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
] as const

const ACCOUNT_LABELS: Record<string, string> = {
  AR: "Accounts Receivable",
  AP: "Accounts Payable",
  CASH: "Cash / Bank",
  SALES_GROSS: "Sales Gross (POC)",
  PURCHASES_GROSS: "Purchases Gross (POC)",
}

const CLOSING_KINDS: {
  kind: ClosingEntryKind
  label: string
  cardLabel: string
  docLabel: string
  defaultDebit: string
  defaultCredit: string
  tone: "primary" | "success" | "warning" | "default"
  badgeVariant: "secondary" | "success" | "warning" | "outline"
}[] = [
  {
    kind: "AR_INVOICE",
    label: "AR Invoice",
    cardLabel: "AR Invoices (Sales Gross)",
    docLabel: "AR Invoice",
    defaultDebit: "AR",
    defaultCredit: "SALES_GROSS",
    tone: "primary",
    badgeVariant: "secondary",
  },
  {
    kind: "AR_RECEIPT",
    label: "AR Receipt",
    cardLabel: "AR Receipts (Cash In)",
    docLabel: "Receipt",
    defaultDebit: "CASH",
    defaultCredit: "AR",
    tone: "success",
    badgeVariant: "success",
  },
  {
    kind: "AP_INVOICE",
    label: "AP Invoice",
    cardLabel: "AP Invoices (Purchases Gross)",
    docLabel: "AP Invoice",
    defaultDebit: "PURCHASES_GROSS",
    defaultCredit: "AP",
    tone: "warning",
    badgeVariant: "warning",
  },
  {
    kind: "AP_PAYMENT",
    label: "AP Payment",
    cardLabel: "AP Payments (Cash Out)",
    docLabel: "Payment",
    defaultDebit: "AP",
    defaultCredit: "CASH",
    tone: "default",
    badgeVariant: "outline",
  },
]

const kindMetaMap = new Map(CLOSING_KINDS.map((entry) => [entry.kind, entry]))

function shiftPeriod(period: string, deltaMonths: number): string {
  const [yStr, mStr] = period.split("-")
  const year = Number(yStr)
  const monthIndex = Number(mStr) - 1
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex)) return period
  const totalMonths = year * 12 + monthIndex + deltaMonths
  const nextYear = Math.floor(totalMonths / 12)
  const nextMonth = ((totalMonths % 12) + 12) % 12
  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth + 1).padStart(2, "0")}`
}

function formatPeriodLabel(period: string): string {
  const [year, month] = period.split("-")
  const found = MONTHS.find((m) => m.value === month)
  return found ? `${found.label} ${year}` : period
}

export function ClosingPage({
  unit,
  unitInfo,
}: {
  unit: number
  unitInfo?: BusinessUnit
}) {
  const currentPeriod = today().slice(0, 7)
  const [period, setPeriod] = useState(currentPeriod)
  const [page, setPage] = useState(1)
  const [kindFilter, setKindFilter] = useState("all")
  const [search, setSearch] = useState("")

  const report = useClosingReport(unit, period, page)

  const [selectedYear, selectedMonth] = period.split("-")

  const yearOptions = useMemo(() => {
    const baseYear = Number(currentPeriod.slice(0, 4))
    const activeYear = Number(selectedYear)
    const minYear = Math.min(baseYear - 4, activeYear)
    const maxYear = Math.max(baseYear + 1, activeYear)
    const list: { value: string; label: string }[] = []
    for (let y = maxYear; y >= minYear; y -= 1) {
      list.push({ value: String(y), label: String(y) })
    }
    return list
  }, [currentPeriod, selectedYear])

  function changePeriod(nextPeriod: string) {
    setPeriod(nextPeriod)
    setPage(1)
  }

  const totalsByKind = useMemo(() => {
    const map = new Map<
      ClosingEntryKind,
      { debit: string; credit: string; amountCents: bigint }
    >()
    for (const total of report.data?.totals ?? []) {
      const existing = map.get(total.kind)
      const cents = toCents(total.amount)
      if (existing) {
        existing.amountCents += cents
      } else {
        map.set(total.kind, {
          debit: total.debit,
          credit: total.credit,
          amountCents: cents,
        })
      }
    }
    return map
  }, [report.data?.totals])

  const grandTotalCents = useMemo(
    () =>
      (report.data?.totals ?? []).reduce(
        (sum, row) => sum + toCents(row.amount),
        0n
      ),
    [report.data?.totals]
  )

  const rawEntries = useMemo(
    () => paginatedItems(report.data?.entries),
    [report.data?.entries]
  )
  const entriesMeta = paginatedMeta(report.data?.entries)

  const entryRows = useMemo<ClosingEntryRow[]>(
    () =>
      rawEntries.map((row, index) => ({
        ...row,
        id: `${row.kind}::${row.document_id}::${row.entry_date}::${index}`,
      })),
    [rawEntries]
  )

  const filteredEntries = useMemo(() => {
    const term = search.trim().toLowerCase()
    return entryRows.filter((row) => {
      if (kindFilter !== "all" && row.kind !== kindFilter) return false
      if (!term) return true
      const meta = kindMetaMap.get(row.kind)
      const docText = `${meta?.docLabel ?? row.kind} #${row.document_id}`.toLowerCase()
      return (
        docText.includes(term) ||
        String(row.document_id).includes(term) ||
        row.debit.toLowerCase().includes(term) ||
        row.credit.toLowerCase().includes(term) ||
        (meta?.label ?? "").toLowerCase().includes(term)
      )
    })
  }, [entryRows, kindFilter, search])

  const hasFilters = Boolean(search.trim()) || kindFilter !== "all"

  const entryColumns = useMemo<ColumnDef<ClosingEntryRow>[]>(
    () => [
      {
        accessorKey: "entry_date",
        header: "Entry date",
        cell: ({ row }) => (
          <span className="tabular-nums">
            {tanggal(row.original.entry_date)}
          </span>
        ),
      },
      {
        accessorKey: "kind",
        header: "Type",
        cell: ({ row }) => {
          const meta = kindMetaMap.get(row.original.kind)
          return (
            <Badge variant={meta?.badgeVariant ?? "outline"}>
              {meta?.label ?? row.original.kind}
            </Badge>
          )
        },
      },
      {
        accessorKey: "document_id",
        header: "Document",
        cell: ({ row }) => {
          const meta = kindMetaMap.get(row.original.kind)
          return (
            <span className="font-medium tabular-nums">
              {meta?.docLabel ?? "Document"} #{row.original.document_id}
            </span>
          )
        },
      },
      {
        accessorKey: "debit",
        header: "Debit",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-[11px]">
              {row.original.debit}
            </Badge>
            <span className="hidden text-xs text-muted-foreground lg:inline">
              {ACCOUNT_LABELS[row.original.debit] ?? row.original.debit}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "credit",
        header: "Credit",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="font-mono text-[11px]">
              {row.original.credit}
            </Badge>
            <span className="hidden text-xs text-muted-foreground lg:inline">
              {ACCOUNT_LABELS[row.original.credit] ?? row.original.credit}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "amount",
        header: () => <div className="text-right">Amount</div>,
        cell: ({ row }) => (
          <div className="text-right font-semibold tabular-nums">
            {rupiah(row.original.amount)}
          </div>
        ),
      },
    ],
    []
  )

  return (
    <div className="flex flex-col gap-6">
      <ErrorMessage error={report.error} />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3.5">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge variant="secondary">
              {unitInfo ? unitInfo.code : "PT"}
            </Badge>
            <span className="font-medium">
              {unitInfo ? unitInfo.name : "Active business unit"}
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <CalendarCheck aria-hidden className="size-4 text-primary" />
              {formatPeriodLabel(period)}
            </span>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              ({period})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Previous month"
                    onClick={() => changePeriod(shiftPeriod(period, -1))}
                  />
                }
              >
                <AngleLeft aria-hidden />
              </TooltipTrigger>
              <TooltipContent>Previous month</TooltipContent>
            </Tooltip>

            <OptionSelect
              label="Closing month"
              className="w-36"
              value={selectedMonth}
              options={MONTHS}
              onChange={(month) => {
                if (month) changePeriod(`${selectedYear}-${month}`)
              }}
            />

            <OptionSelect
              label="Closing year"
              className="w-26"
              value={selectedYear}
              options={yearOptions}
              onChange={(year) => {
                if (year) changePeriod(`${year}-${selectedMonth}`)
              }}
            />

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Next month"
                    onClick={() => changePeriod(shiftPeriod(period, 1))}
                  />
                }
              >
                <AngleRight aria-hidden />
              </TooltipTrigger>
              <TooltipContent>Next month</TooltipContent>
            </Tooltip>

            {period !== currentPeriod && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => changePeriod(currentPeriod)}
              >
                This month
              </Button>
            )}

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Refresh closing report"
                    disabled={report.isFetching}
                    onClick={() => void report.refetch()}
                  />
                }
              >
                <Refresh
                  aria-hidden
                  className={cn(report.isFetching && "animate-spin")}
                />
              </TooltipTrigger>
              <TooltipContent>Refresh closing report</TooltipContent>
            </Tooltip>
          </div>
        </CardContent>
      </Card>

      <Alert className="border-warning-border bg-warning-surface/70 text-warning-foreground">
        <InfoCircle aria-hidden />
        <AlertTitle>POC gross closing mapping (not permanent GL)</AlertTitle>
        <AlertDescription className="text-warning-foreground/90">
          Figures below reflect gross document activity for{" "}
          {formatPeriodLabel(period)} using temporary accounts (
          <code>SALES_GROSS</code>, <code>PURCHASES_GROSS</code>,{" "}
          <code>AR</code>, <code>AP</code>, <code>CASH</code>). Accounting
          opening balances, separate tax/VAT, COGS/HPP, bank reconciliation,
          permanent GL posting, and period locking are not included in this POC.
        </AlertDescription>
      </Alert>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {CLOSING_KINDS.map((config) => {
          const total = totalsByKind.get(config.kind)
          const amountDisplay = report.isPending
            ? "—"
            : total
              ? rupiah(centsToDecimal(total.amountCents))
              : rupiah(0)
          return (
            <MetricCard
              key={config.kind}
              label={config.cardLabel}
              value={amountDisplay}
              hint={`Dr ${total?.debit ?? config.defaultDebit} · Cr ${total?.credit ?? config.defaultCredit}`}
              tone={config.tone}
              size="compact"
              active={kindFilter === config.kind}
              onClick={() =>
                setKindFilter((prev) =>
                  prev === config.kind ? "all" : config.kind
                )
              }
            />
          )
        })}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Period totals by entry type</CardTitle>
            <CardDescription>
              Grouped debit and credit totals for {formatPeriodLabel(period)}.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent flush>
          {report.isPending ? (
            <div className="flex flex-col gap-3 p-(--card-padding)">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-5/6" />
              <Skeleton className="h-5 w-4/6" />
            </div>
          ) : (report.data?.totals ?? []).length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={`No closing activity in ${formatPeriodLabel(period)}`}
              description="AR invoices, customer receipts, AP vendor invoices, and vendor payments dated within this month will summarize here."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Entry type</TableHead>
                  <TableHead scope="col">Debit account</TableHead>
                  <TableHead scope="col">Credit account</TableHead>
                  <TableHead scope="col" className="text-right">
                    Total amount
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(report.data?.totals ?? []).map((row) => {
                  const meta = kindMetaMap.get(row.kind)
                  return (
                    <TableRow key={`${row.kind}-${row.debit}-${row.credit}`}>
                      <TableCell>
                        <Badge variant={meta?.badgeVariant ?? "outline"}>
                          {meta?.label ?? row.kind}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className="font-mono text-[11px]"
                          >
                            {row.debit}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {ACCOUNT_LABELS[row.debit] ?? row.debit}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="secondary"
                            className="font-mono text-[11px]"
                          >
                            {row.credit}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {ACCOUNT_LABELS[row.credit] ?? row.credit}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {rupiah(row.amount)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={3} className="font-semibold">
                    Total gross debit / credit pairs ({report.data?.totals.length}{" "}
                    {report.data?.totals.length === 1 ? "group" : "groups"})
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {rupiah(centsToDecimal(grandTotalCents))}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>
              Closing entries
              {report.data ? ` (${entriesMeta.total})` : ""}
            </CardTitle>
            <CardDescription>
              Document-level debit/credit pairs for {formatPeriodLabel(period)}.
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-56">
                <InputGroupInput
                  type="search"
                  aria-label="Search document ID or account"
                  placeholder="Search doc # or account…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <Search
                    aria-hidden
                    className="size-4 text-muted-foreground"
                  />
                </InputGroupAddon>
              </InputGroup>
              <OptionSelect
                label="Filter by entry type"
                className="w-40"
                value={kindFilter}
                options={[
                  { value: "all", label: "All entry types" },
                  ...CLOSING_KINDS.map((entry) => ({
                    value: entry.kind,
                    label: entry.label,
                  })),
                ]}
                onChange={(value) => setKindFilter(value || "all")}
              />
              {hasFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch("")
                    setKindFilter("all")
                  }}
                >
                  <X aria-hidden data-icon="inline-start" />
                  Clear
                </Button>
              )}
            </div>
          </CardAction>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={filteredEntries}
            columns={entryColumns}
            loading={report.isPending}
          />
          {!report.isPending && filteredEntries.length === 0 && (
            <EmptyState
              icon={CalendarCheck}
              title={
                hasFilters
                  ? "No matching closing entries"
                  : `No entries for ${formatPeriodLabel(period)}`
              }
              description={
                hasFilters
                  ? "Try clearing your search query or entry type filter."
                  : "Choose another month with recorded AR/AP invoices or payments."
              }
              action={
                hasFilters ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch("")
                      setKindFilter("all")
                    }}
                  >
                    Reset filters
                  </Button>
                ) : undefined
              }
            />
          )}
        </CardContent>
        {entriesMeta.last_page > 1 && (
          <CardFooter className="justify-between">
            <span className="text-xs text-muted-foreground tabular-nums">
              Showing {filteredEntries.length} of {rawEntries.length} entries on
              page {page} ({entriesMeta.total} total)
            </span>
            <Pagination
              page={page}
              lastPage={entriesMeta.last_page}
              change={setPage}
            />
          </CardFooter>
        )}
      </Card>
    </div>
  )
}
