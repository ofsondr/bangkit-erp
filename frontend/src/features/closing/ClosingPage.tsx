import { useMemo, useState } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import {
  AlertTriangle,
  AngleLeft,
  AngleRight,
  BookOpen,
  CalendarCheck,
  InfoCircle,
  Refresh,
  Search,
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
import { VatBadge } from "@/components/layout/VatBadge"
import type { BusinessUnit } from "@/lib/session"
import { cn } from "@/lib/utils"
import { formatCodeLabel, rupiah, tanggal, today } from "@/utils/format"
import {
  centsToDecimalString,
  POULTRY_EXEMPT_SKU_NOTE,
  VAT_CODE_META,
  VAT_CODES,
} from "@/utils/vat"
import { centsToDecimal, toCents } from "@/features/o2c/queries"
import {
  type ClosingEntryKind,
  type ClosingEntryRow,
  paginatedItems,
  paginatedMeta,
  useClosingReport,
  useClosePeriod,
} from "@/features/inventory/queries"

const MONTHS = [
  { value: "01", label: "Januari" },
  { value: "02", label: "Februari" },
  { value: "03", label: "Maret" },
  { value: "04", label: "April" },
  { value: "05", label: "Mei" },
  { value: "06", label: "Juni" },
  { value: "07", label: "Juli" },
  { value: "08", label: "Agustus" },
  { value: "09", label: "September" },
  { value: "10", label: "Oktober" },
  { value: "11", label: "November" },
  { value: "12", label: "Desember" },
] as const

const ACCOUNT_LABELS: Record<string, string> = {
  AR: "Piutang Usaha (AR)",
  AP: "Utang Usaha (AP)",
  CASH: "Kas / Bank",
  SALES_GROSS: "Penjualan Bruto (POC)",
  PURCHASES_GROSS: "Pembelian Bruto (POC)",
}

const POC_ACCOUNT_CODES = [
  "SALES_GROSS",
  "PURCHASES_GROSS",
  "AR",
  "AP",
  "CASH",
] as const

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
    label: "Invoice AR",
    cardLabel: "Invoice AR (Penjualan Bruto)",
    docLabel: "Invoice AR",
    defaultDebit: "AR",
    defaultCredit: "SALES_GROSS",
    tone: "primary",
    badgeVariant: "secondary",
  },
  {
    kind: "AR_RECEIPT",
    label: "Penerimaan AR",
    cardLabel: "Penerimaan AR (Kas Masuk)",
    docLabel: "Penerimaan",
    defaultDebit: "CASH",
    defaultCredit: "AR",
    tone: "success",
    badgeVariant: "success",
  },
  {
    kind: "AP_INVOICE",
    label: "Invoice AP",
    cardLabel: "Invoice AP (Pembelian Bruto)",
    docLabel: "Invoice AP",
    defaultDebit: "PURCHASES_GROSS",
    defaultCredit: "AP",
    tone: "warning",
    badgeVariant: "warning",
  },
  {
    kind: "AP_PAYMENT",
    label: "Pembayaran AP",
    cardLabel: "Pembayaran AP (Kas Keluar)",
    docLabel: "Pembayaran",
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
  canClose,
}: {
  canClose: boolean
  unit: number
  unitInfo?: BusinessUnit
}) {
  const currentPeriod = today().slice(0, 7)
  const [period, setPeriod] = useState(currentPeriod)
  const [page, setPage] = useState(1)
  const [kindFilter, setKindFilter] = useState("all")
  const [search, setSearch] = useState("")

  const close = useClosePeriod(unit)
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

  const vatSummary = useMemo(() => {
    const vat = report.data?.vat
    if (!vat) return null
    const outputCents = toCents(vat.output)
    const inputCreditableCents = toCents(vat.input_creditable)
    const inputTotalCents = toCents(vat.input_total)
    const inputNonCreditableCents =
      inputTotalCents > inputCreditableCents
        ? inputTotalCents - inputCreditableCents
        : 0n
    const netCents = toCents(vat.net)
    return {
      outputCents,
      inputCreditableCents,
      inputTotalCents,
      inputNonCreditableCents,
      netCents,
      unclassified: vat.unclassified_invoices ?? 0,
    }
  }, [report.data?.vat])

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
      const docText = `${meta?.docLabel ?? formatCodeLabel(row.kind)} #${row.document_id}`.toLowerCase()
      return (
        docText.includes(term) ||
        String(row.document_id).includes(term) ||
        row.debit.toLowerCase().includes(term) ||
        row.credit.toLowerCase().includes(term) ||
        formatCodeLabel(row.debit).toLowerCase().includes(term) ||
        formatCodeLabel(row.credit).toLowerCase().includes(term) ||
        (ACCOUNT_LABELS[row.debit] ?? "").toLowerCase().includes(term) ||
        (ACCOUNT_LABELS[row.credit] ?? "").toLowerCase().includes(term) ||
        (meta?.label ?? "").toLowerCase().includes(term)
      )
    })
  }, [entryRows, kindFilter, search])

  const hasFilters = Boolean(search.trim()) || kindFilter !== "all"

  const entryColumns = useMemo<ColumnDef<ClosingEntryRow>[]>(
    () => [
      {
        accessorKey: "entry_date",
        header: "Tanggal Entri",
        cell: ({ row }) => (
          <span className="tabular-nums">
            {tanggal(row.original.entry_date)}
          </span>
        ),
      },
      {
        accessorKey: "kind",
        header: "Jenis",
        cell: ({ row }) => {
          const meta = kindMetaMap.get(row.original.kind)
          return (
            <Badge variant={meta?.badgeVariant ?? "outline"}>
              {meta?.label ?? formatCodeLabel(row.original.kind)}
            </Badge>
          )
        },
      },
      {
        accessorKey: "document_id",
        header: "Dokumen",
        cell: ({ row }) => {
          const meta = kindMetaMap.get(row.original.kind)
          return (
            <span className="font-medium tabular-nums">
              {meta?.docLabel ?? "Dokumen"} #{row.original.document_id}
            </span>
          )
        },
      },
      {
        accessorKey: "debit",
        header: "Debit",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="tabular-nums">
              {formatCodeLabel(row.original.debit)}
            </Badge>
            <span className="hidden text-xs text-muted-foreground lg:inline">
              {ACCOUNT_LABELS[row.original.debit] ??
                formatCodeLabel(row.original.debit)}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "credit",
        header: "Kredit",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="tabular-nums">
              {formatCodeLabel(row.original.credit)}
            </Badge>
            <span className="hidden text-xs text-muted-foreground lg:inline">
              {ACCOUNT_LABELS[row.original.credit] ??
                formatCodeLabel(row.original.credit)}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "amount",
        header: () => <div className="text-right">Nominal</div>,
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
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge variant="secondary">
              {unitInfo ? unitInfo.code : "PT"}
            </Badge>
            <span className="font-medium">
              {unitInfo ? unitInfo.name : "PT Aktif"}
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="inline-flex items-center gap-2 font-medium text-foreground">
              <CalendarCheck aria-hidden className="size-4 text-primary" />
              {formatPeriodLabel(period)}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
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
                    aria-label="Bulan sebelumnya"
                    onClick={() => changePeriod(shiftPeriod(period, -1))}
                  />
                }
              >
                <AngleLeft aria-hidden />
              </TooltipTrigger>
              <TooltipContent>Bulan sebelumnya</TooltipContent>
            </Tooltip>

            <OptionSelect
              label="Bulan closing"
              className="w-36"
              value={selectedMonth}
              options={MONTHS}
              onChange={(month) => {
                if (month) changePeriod(`${selectedYear}-${month}`)
              }}
            />

            <OptionSelect
              label="Tahun closing"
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
                    aria-label="Bulan berikutnya"
                    onClick={() => changePeriod(shiftPeriod(period, 1))}
                  />
                }
              >
                <AngleRight aria-hidden />
              </TooltipTrigger>
              <TooltipContent>Bulan berikutnya</TooltipContent>
            </Tooltip>

            {report.data?.closure && <Badge>Periode ditutup</Badge>}
            {canClose && report.data && !report.data.closure && period < currentPeriod && (
              <Button variant="outline" disabled={close.isPending} onClick={() => {
                if (window.confirm(`Tutup ${period} untuk ${unitInfo?.name ?? "PT aktif"}? Posting stok dan keuangan periode ini akan dikunci.`)) close.mutate(period)
              }}>
                Tutup periode
              </Button>
            )}
            {period !== currentPeriod && (
              <Button
                type="button"
                variant="outline"
                onClick={() => changePeriod(currentPeriod)}
              >
                Bulan ini
              </Button>
            )}

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Muat ulang laporan closing"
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
              <TooltipContent>Muat ulang laporan closing</TooltipContent>
            </Tooltip>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>
              Rekap PPN Masa Pajak · {formatPeriodLabel(period)}
            </CardTitle>
            <CardDescription>
              Perhitungan PPN Keluaran dan PPN Masukan untuk{" "}
              {unitInfo ? `${unitInfo.code} - ${unitInfo.name}` : "PT aktif"}{" "}
              berdasarkan tanggal Faktur Pajak (atau tanggal invoice bila Faktur
              Pajak belum diisi).
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {vatSummary && vatSummary.unclassified > 0 && (
            <Alert
              variant="warning"
              className="gap-y-1 px-4 py-3 has-[>svg]:gap-x-3"
            >
              <AlertTriangle aria-hidden />
              <AlertTitle className="line-clamp-none leading-snug font-semibold">
                {vatSummary.unclassified} invoice belum memiliki klasifikasi PPN
              </AlertTitle>
              <AlertDescription className="justify-items-stretch">
                <p>
                  Terdapat {vatSummary.unclassified} invoice lama tanpa data
                  DPP/PPN pada masa pajak {formatPeriodLabel(period)} sehingga
                  tidak terhitung dalam saldo PPN di bawah.
                </p>
              </AlertDescription>
            </Alert>
          )}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="PPN Keluaran"
              loading={report.isPending}
              value={
                report.isPending || !vatSummary
                  ? "—"
                  : rupiah(centsToDecimalString(vatSummary.outputCents))
              }
              hint="Total PPN dari invoice penjualan (AR)"
              tone="primary"
              size="compact"
            />
            <MetricCard
              label="PPN Masukan (Dikreditkan)"
              loading={report.isPending}
              value={
                report.isPending || !vatSummary
                  ? "—"
                  : rupiah(
                      centsToDecimalString(vatSummary.inputCreditableCents)
                    )
              }
              hint="Invoice vendor dengan PPN masukan dapat dikreditkan"
              tone="success"
              size="compact"
            />
            <MetricCard
              label="PPN Masukan Tidak Dikreditkan"
              loading={report.isPending}
              value={
                report.isPending || !vatSummary
                  ? "—"
                  : rupiah(
                      centsToDecimalString(vatSummary.inputNonCreditableCents)
                    )
              }
              hint={
                vatSummary
                  ? `Total seluruh PPN masukan: ${rupiah(centsToDecimalString(vatSummary.inputTotalCents))}`
                  : "Menghitung total PPN masukan…"
              }
              tone="default"
              size="compact"
            />
            <MetricCard
              label={
                !vatSummary || vatSummary.netCents === 0n
                  ? "PPN Neto (Nihil)"
                  : vatSummary.netCents > 0n
                    ? "PPN Kurang Bayar (Setor)"
                    : "PPN Lebih Bayar (Kompensasi)"
              }
              loading={report.isPending}
              value={
                report.isPending || !vatSummary
                  ? "—"
                  : rupiah(
                      centsToDecimalString(
                        vatSummary.netCents < 0n
                          ? -vatSummary.netCents
                          : vatSummary.netCents
                      )
                    )
              }
              hint="PPN Keluaran dikurangi PPN Masukan yang dapat dikreditkan"
              tone={
                !vatSummary || vatSummary.netCents === 0n
                  ? "default"
                  : vatSummary.netCents > 0n
                    ? "warning"
                    : "success"
              }
              size="compact"
            />
          </div>

          <div className="surface-inset p-4">
            <p className="text-xs font-semibold text-foreground">
              Acuan klasifikasi PPN Indonesia aktif
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {VAT_CODES.map((code) => {
                const meta = VAT_CODE_META[code]
                return (
                  <div
                    key={code}
                    className="surface-subcard flex flex-col gap-1 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <VatBadge code={code} compact />
                      <span className="font-medium text-muted-foreground">
                        {meta.rateLabel}
                      </span>
                    </div>
                    <p className="text-muted-foreground">{meta.description}</p>
                  </div>
                )
              })}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                Catatan verifikasi SKU:
              </span>{" "}
              {POULTRY_EXEMPT_SKU_NOTE}
            </p>
          </div>
        </CardContent>
      </Card>

      <Alert
        variant="warning"
        className="gap-y-2 px-4 py-4 has-[>svg]:gap-x-3 sm:px-6"
      >
        <InfoCircle aria-hidden />
        <AlertTitle className="line-clamp-none flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-snug font-semibold">
          <span>Pemetaan Closing Bruto POC</span>
          <Badge
            variant="outline"
            className="bg-card/90 text-warning-foreground ring-warning-border"
          >
            Bukan GL permanen
          </Badge>
        </AlertTitle>
        <AlertDescription className="justify-items-stretch gap-3">
          <p className="text-sm leading-relaxed text-warning-foreground/95">
            Rekap PPN di atas dihitung dari klasifikasi pajak transaksi,
            sedangkan tabel entri di bawah merangkum aktivitas dokumen bruto
            periode {formatPeriodLabel(period)} menggunakan akun sementara.
          </p>
          <div
            className="flex flex-wrap items-center gap-2"
            aria-label="Kode akun sementara POC"
          >
            <span className="text-xs font-medium text-warning-foreground/80">
              Akun sementara:
            </span>
            {POC_ACCOUNT_CODES.map((code) => (
              <Badge
                key={code}
                variant="outline"
                className="bg-card/90 text-warning-foreground ring-warning-border tabular-nums"
              >
                {formatCodeLabel(code)}
              </Badge>
            ))}
          </div>
          <p className="border-t border-warning-border/60 pt-3 text-xs leading-relaxed text-warning-foreground/80">
            <span className="font-medium text-warning-foreground">
              Belum termasuk:
            </span>{" "}
            saldo awal akuntansi, HPP/COGS, rekonsiliasi bank, posting GL
            permanen, dan penguncian periode.
          </p>
        </AlertDescription>
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {CLOSING_KINDS.map((config) => {
          const total = totalsByKind.get(config.kind)
          const amountDisplay =
            report.isPending || report.isError
              ? "—"
              : total
                ? rupiah(centsToDecimal(total.amountCents))
                : rupiah(0)
          return (
            <MetricCard
              key={config.kind}
              label={config.cardLabel}
              loading={report.isPending}
              value={amountDisplay}
              hint={`Dr ${formatCodeLabel(total?.debit ?? config.defaultDebit)} · Cr ${formatCodeLabel(total?.credit ?? config.defaultCredit)}`}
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
            <CardTitle>Total periode per jenis entri</CardTitle>
            <CardDescription>
              Ringkasan total debit dan kredit untuk {formatPeriodLabel(period)}.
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
          ) : report.isError ? (
            <EmptyState
              icon={AlertTriangle}
              title="Laporan closing tidak dapat dimuat"
              description="Periksa pesan galat di atas lalu coba muat ulang laporan."
            />
          ) : (report.data?.totals ?? []).length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={`Belum ada aktivitas closing di ${formatPeriodLabel(period)}`}
              description="Invoice AR, penerimaan pembayaran, invoice vendor AP, dan pembayaran vendor pada bulan ini akan dirangkum di sini."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Jenis entri</TableHead>
                  <TableHead scope="col">Akun debit</TableHead>
                  <TableHead scope="col">Akun kredit</TableHead>
                  <TableHead scope="col" className="text-right">
                    Total nominal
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
                          {meta?.label ?? formatCodeLabel(row.kind)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="tabular-nums">
                            {formatCodeLabel(row.debit)}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {ACCOUNT_LABELS[row.debit] ??
                              formatCodeLabel(row.debit)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary" className="tabular-nums">
                            {formatCodeLabel(row.credit)}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {ACCOUNT_LABELS[row.credit] ??
                              formatCodeLabel(row.credit)}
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
                    Total pasangan debit / kredit bruto (
                    {report.data?.totals.length} kelompok)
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
              Daftar entri closing
              {report.data ? ` (${entriesMeta.total})` : ""}
            </CardTitle>
            <CardDescription>
              Pasangan debit/kredit per dokumen untuk {formatPeriodLabel(period)}.
            </CardDescription>
          </div>
          <CardAction>
            <div className="flex flex-wrap items-center gap-2">
              <InputGroup className="w-64">
                <InputGroupInput
                  type="search"
                  aria-label="Cari ID dokumen atau akun"
                  placeholder="Cari no. dokumen atau akun…"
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
                label="Filter berdasarkan jenis entri"
                className="w-40"
                value={kindFilter}
                options={[
                  { value: "all", label: "Semua jenis" },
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
                  Hapus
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
          {!report.isPending && !report.isError && filteredEntries.length === 0 && (
            <EmptyState
              icon={CalendarCheck}
              title={
                hasFilters
                  ? "Tidak ada entri yang cocok"
                  : `Belum ada entri untuk ${formatPeriodLabel(period)}`
              }
              description={
                hasFilters
                  ? "Coba hapus kata pencarian atau filter jenis entri."
                  : "Pilih bulan lain yang memiliki transaksi invoice atau pembayaran AR/AP."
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
                    Reset filter
                  </Button>
                ) : undefined
              }
            />
          )}
        </CardContent>
        {entriesMeta.last_page > 1 && (
          <CardFooter className="justify-between">
            <span className="text-xs text-muted-foreground tabular-nums">
              Menampilkan {filteredEntries.length} dari {rawEntries.length} entri
              di halaman {page} (total {entriesMeta.total})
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
