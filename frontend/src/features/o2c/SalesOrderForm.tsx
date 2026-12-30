import { useMemo, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useFieldArray, useForm, useWatch } from "react-hook-form"
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle,
  FileAttachment,
  Paperclip,
  Pen,
  Plus,
  Save,
  ShoppingBag,
  Trash2,
} from "@/components/icons"
import { z } from "zod"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { FormCurrencyInput } from "@/components/layout/CurrencyInput"
import { FormDatePicker } from "@/components/layout/DatePicker"
import { ErrorMessage } from "@/components/layout/feedback"
import { FormSelect, OptionSelect } from "@/components/layout/OptionSelect"
import { InfoTooltip } from "@/components/layout/PageGuide"
import { StatusBadge } from "@/components/layout/StatusBadge"
import { VatBadge } from "@/components/layout/VatBadge"
import { WorkspaceLoading } from "@/components/layout/WorkspaceLoading"
import {
  formatQty,
  parseNumeric,
  useInventoryBalances,
} from "@/features/inventory/queries"
import type { MasterData } from "@/features/master-data/queries"
import { cn } from "@/lib/utils"
import { rupiah, tanggal, today, unitLabel } from "@/utils/format"
import { isSellableItem } from "@/utils/itemClassification"
import {
  centsToDecimalString,
  computeVatCents,
  defaultItemTaxCode,
  needsSkuVerificationNote,
  POULTRY_EXEMPT_SKU_NOTE,
  VAT_CODE_META,
  VAT_CODES,
  VAT_OPTIONS,
} from "@/utils/vat"
import { formatFileSize } from "./CustomerPurchaseOrderForm"
import { CreateCustomerDialog } from "./O2cDialogs"
import {
  centsToDecimal,
  type Customer,
  type CustomerPurchaseOrder,
  invoiceRemainingCents,
  paginatedItems,
  type SalesInvoice,
  toCents,
  useConvertibleCustomerPurchaseOrders,
  useCustomerPurchaseOrderAction,
  useO2cSave,
} from "./queries"

const units = ["Sak", "Kg", "Box", "Ekor", "Pcs", "Trip"] as const

const formSchema = z.object({
  customer_id: z.string().min(1, "Pilih pelanggan eksternal."),
  date: z.iso.date("Pilih tanggal pesanan."),
  items: z
    .array(
      z.object({
        item_id: z.string().min(1, "Pilih item."),
        qty: z
          .string()
          .regex(/^\d{1,10}(\.\d{1,2})?$/, "Masukkan jumlah yang valid.")
          .refine(
            (value) => Number(value) > 0,
            "Jumlah harus lebih besar dari nol."
          ),
        uom: z.enum(units),
        unit_price: z
          .string()
          .regex(
            /^\d{1,13}(\.\d{1,2})?$/,
            "Masukkan nominal dengan maksimal dua angka desimal."
          )
          .refine(
            (value) => Number(value) > 0,
            "Harga satuan harus lebih besar dari nol."
          ),
        tax_code: z.enum(VAT_CODES),
        tax_reason: z.string().max(255, "Alasan override maksimal 255 karakter."),
      })
    )
    .min(1, "Tambahkan minimal satu item."),
})

type Fields = z.infer<typeof formSchema>
type CreateMode = "from_po" | "manual"

const defaultLine: Fields["items"][number] = {
  item_id: "",
  qty: "1",
  uom: "Kg",
  unit_price: "",
  tax_code: "STANDARD",
  tax_reason: "",
}

function parseScaled(value: string | null | undefined) {
  if (typeof value !== "string" || !/^\d{1,13}(\.\d{1,2})?$/.test(value))
    return 0n
  const [whole, fraction = ""] = value.split(".")
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))
}

function lineSubtotalCents(qty: string, unitPrice: string) {
  const scaled = parseScaled(qty) * parseScaled(unitPrice)
  return (scaled + 50n) / 100n
}

function FeasibilityCheck({
  ok,
  loading = false,
  title,
  detail,
}: {
  ok: boolean
  loading?: boolean
  title: string
  detail: string
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-lg border-0 p-4 text-sm ring-1 ring-inset",
        loading
          ? "bg-recessed/70 ring-hairline"
          : ok
            ? "bg-success-surface/65 ring-success-border"
            : "bg-destructive-surface/70 ring-destructive-border"
      )}
    >
      <span
        className={cn(
          "mt-0.5 shrink-0",
          loading
            ? "text-muted-foreground"
            : ok
              ? "text-success-foreground"
              : "text-destructive-ink"
        )}
      >
        {loading ? (
          <Spinner label="Memeriksa kesiapan" />
        ) : ok ? (
          <CheckCircle aria-hidden className="size-4" />
        ) : (
          <AlertTriangle aria-hidden className="size-4" />
        )}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="font-semibold text-foreground">{title}</span>
        <span className="text-xs leading-normal text-muted-foreground">
          {detail}
        </span>
      </div>
    </div>
  )
}

export function SalesOrderForm({
  unit,
  master,
  customers,
  overdueInvoicesByCustomerId,
  onSaved,
  onOpenCustomerPo,
}: {
  unit: number
  master: MasterData
  customers: Customer[]
  overdueInvoicesByCustomerId?: Map<number, SalesInvoice[]>
  onSaved: (id: number) => void
  onOpenCustomerPo?: (customerPoId: number) => void
}) {
  const save = useO2cSave(unit)
  const convertAction = useCustomerPurchaseOrderAction(unit)
  const convertiblePosQuery = useConvertibleCustomerPurchaseOrders(unit, true)
  const balances = useInventoryBalances(unit, 1, true)

  const [mode, setMode] = useState<CreateMode>("from_po")
  const [selectedPoId, setSelectedPoId] = useState<string>("")
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false)

  const sellableItems = useMemo(
    () => master.items.filter((item) => isSellableItem(item)),
    [master.items]
  )
  const itemById = useMemo(
    () => new Map(master.items.map((item) => [item.id, item])),
    [master.items]
  )
  const customerById = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  )
  const externalCustomers = useMemo(
    () =>
      customers.filter(
        (c) =>
          !c.is_internal &&
          c.linked_business_unit_id === null &&
          c.is_active !== false &&
          c.is_active !== 0
      ),
    [customers]
  )
  const itemOptions = useMemo(
    () =>
      sellableItems.map((item) => ({
        value: String(item.id),
        label: `${item.sku} - ${item.name}`,
      })),
    [sellableItems]
  )

  const convertiblePos = useMemo(
    () =>
      paginatedItems(convertiblePosQuery.data).filter(
        (po) => po.status === "DITERIMA" || po.status === "VALIDASI"
      ),
    [convertiblePosQuery.data]
  )

  const resolvedSelectedPoId = useMemo(() => {
    if (
      selectedPoId &&
      convertiblePos.some((po) => String(po.id) === selectedPoId)
    ) {
      return selectedPoId
    }
    return convertiblePos.length === 1 ? String(convertiblePos[0].id) : ""
  }, [selectedPoId, convertiblePos])

  const selectedPo: CustomerPurchaseOrder | null = useMemo(
    () =>
      convertiblePos.find((po) => String(po.id) === resolvedSelectedPoId) ??
      null,
    [convertiblePos, resolvedSelectedPoId]
  )

  const stockByKey = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of paginatedItems(balances.data)) {
      const key = `${row.item_id}/${row.uom.toLowerCase()}`
      map.set(key, (map.get(key) ?? 0) + parseNumeric(row.balance))
    }
    return map
  }, [balances.data])

  const selectedPoLines = useMemo(
    () => (selectedPo && Array.isArray(selectedPo.items) ? selectedPo.items : []),
    [selectedPo]
  )

  const selectedPoValidation = useMemo(() => {
    if (!selectedPo) return null

    const invalidPriceLines = selectedPoLines.filter((line) => {
      const missingFromActiveMaster = !itemById.has(line.item_id)
      return missingFromActiveMaster || parseNumeric(line.unit_price) <= 0
    })

    const requestedByKey = new Map<
      string,
      { item_id: number; uom: string; qty: number }
    >()
    for (const line of selectedPoLines) {
      const key = `${line.item_id}/${line.uom.toLowerCase()}`
      const existing = requestedByKey.get(key)
      const qty = parseNumeric(line.qty)
      if (existing) existing.qty += qty
      else requestedByKey.set(key, { item_id: line.item_id, uom: line.uom, qty })
    }

    const stockShortages: Array<{
      label: string
      requested: number
      available: number
      uom: string
    }> = []
    for (const [key, req] of requestedByKey) {
      const available = stockByKey.get(key) ?? 0
      if (req.qty > available) {
        const item = itemById.get(req.item_id)
        stockShortages.push({
          label: item ? `${item.sku} - ${item.name}` : `Item #${req.item_id}`,
          requested: req.qty,
          available,
          uom: req.uom,
        })
      }
    }

    const overdueInvoices =
      overdueInvoicesByCustomerId?.get(selectedPo.customer_id) ?? []
    const overdueTotalCents = overdueInvoices.reduce(
      (sum, inv) => sum + invoiceRemainingCents(inv),
      0n
    )

    return {
      priceOk: invalidPriceLines.length === 0,
      invalidPriceCount: invalidPriceLines.length,
      stockOk: stockShortages.length === 0,
      stockShortages,
      overdueOk: overdueInvoices.length === 0,
      overdueCount: overdueInvoices.length,
      overdueTotalCents,
    }
  }, [selectedPo, selectedPoLines, itemById, stockByKey, overdueInvoicesByCustomerId])

  const selectedPoSummary = useMemo(() => {
    if (!selectedPo) return null
    const taxCents = toCents(selectedPo.tax_amount)
    const totalCents = toCents(selectedPo.total_amount)
    const subtotalCents = totalCents - taxCents
    const hasLineVat = selectedPoLines.some((line) => Boolean(line.tax_code))
    const totalDppCents = selectedPoLines.reduce(
      (sum, line) => sum + toCents(line.dpp),
      0n
    )
    const hasExemptLine = selectedPoLines.some(
      (line) => line.tax_code === "EXEMPT"
    )
    return {
      taxCents,
      totalCents,
      subtotalCents,
      hasLineVat,
      totalDppCents,
      hasExemptLine,
    }
  }, [selectedPo, selectedPoLines])

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<Fields>({
    resolver: zodResolver(
      formSchema.superRefine((values, context) => {
        values.items.forEach((line, index) => {
          const masterItem = itemById.get(Number(line.item_id))
          if (!masterItem) return
          const expectedDefault = defaultItemTaxCode(masterItem)
          if (line.tax_code !== expectedDefault && !line.tax_reason.trim()) {
            context.addIssue({
              code: "custom",
              path: ["items", index, "tax_reason"],
              message:
                "Alasan perubahan pajak wajib diisi saat mengubah klasifikasi default item.",
            })
          }
        })
      })
    ),
    defaultValues: {
      customer_id: "",
      date: today(),
      items: [defaultLine],
    },
  })

  const { fields, append, remove } = useFieldArray({
    name: "items",
    control,
  })
  const watchedItems = useWatch({ control, name: "items" })
  const watchedCustomerId = useWatch({ control, name: "customer_id" })

  const matchingUnconvertedPos = useMemo(() => {
    const id = Number(watchedCustomerId)
    if (!id) return []
    return convertiblePos.filter((po) => po.customer_id === id)
  }, [convertiblePos, watchedCustomerId])

  const totals = watchedItems.reduce(
    (acc, line) => {
      const sub = lineSubtotalCents(line.qty ?? "", line.unit_price ?? "")
      const calc = computeVatCents(sub, line.tax_code ?? "STANDARD")
      return {
        subtotal: acc.subtotal + calc.subtotalCents,
        dpp: acc.dpp + calc.dppCents,
        tax: acc.tax + calc.taxCents,
        total: acc.total + calc.grossCents,
      }
    },
    { subtotal: 0n, dpp: 0n, tax: 0n, total: 0n }
  )

  const hasExemptLine = watchedItems.some((line) => {
    const item = itemById.get(Number(line.item_id))
    return needsSkuVerificationNote(line.tax_code, item?.category)
  })

  function customerName(customerId: number) {
    return customerById.get(customerId)?.name ?? `Pelanggan #${customerId}`
  }

  function handleSelectPo(poId: string) {
    convertAction.reset()
    setSelectedPoId(poId)
  }

  function handleConvertSelectedPo() {
    if (!selectedPo) return
    convertAction.mutate(
      {
        path: `/customer-purchase-orders/${selectedPo.id}/convert`,
        body: {},
        successMessage: `Sales Order berhasil dibuat dari PO ${selectedPo.po_number}`,
      },
      {
        onSuccess: (result) => {
          if (result.data?.id) {
            onSaved(result.data.id)
          }
        },
      }
    )
  }

  return (
    <>
      <Tabs
        value={mode}
        onValueChange={(value) => {
          if (value === "from_po" || value === "manual") {
            setMode(value)
          }
        }}
        className="gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList aria-label="Sumber pembuatan Sales Order">
            <TabsTrigger value="from_po">
              <FileAttachment aria-hidden data-icon="inline-start" />
              Dari PO Pelanggan
              <Badge variant="secondary" className="ml-1 tabular-nums">
                {convertiblePos.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="manual">
              <Pen aria-hidden data-icon="inline-start" />
              SO Manual (Tanpa PO)
            </TabsTrigger>
          </TabsList>
          <p className="text-xs text-muted-foreground">
            {mode === "from_po"
              ? "Konversi PO Pelanggan yang sudah masuk agar item dan PPN tidak diinput ganda."
              : "Khusus order langsung pelanggan eksternal tanpa dokumen PO Pelanggan."}
          </p>
        </div>

        <TabsContent value="from_po" keepMounted>
          <Card>
            <CardHeader>
              <CardTitle>Buat Sales Order dari PO Pelanggan</CardTitle>
              <CardDescription>
                Pilih PO Pelanggan yang belum terkonversi untuk melihat detail
                item, PPN, dan kelayakan stok/tagihan, lalu konversi langsung
                menjadi Sales Order tanpa input ulang.
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col gap-6">
              <ErrorMessage error={convertiblePosQuery.error} />

              {convertiblePosQuery.isPending ? (
                <WorkspaceLoading
                  variant="dialog"
                  label="Memuat PO Pelanggan yang belum terkonversi…"
                />
              ) : convertiblePos.length === 0 ? (
                <div className="surface-inset flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-col gap-1">
                    <p className="text-sm font-semibold text-foreground">
                      Tidak ada PO Pelanggan yang menunggu konversi
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Seluruh PO Pelanggan pada PT aktif sudah terkonversi atau
                      ditolak. Jika ini pesanan langsung tanpa dokumen PO, Anda
                      tetap bisa membuat SO Manual.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setMode("manual")}
                  >
                    <Pen aria-hidden data-icon="inline-start" />
                    Buat SO Manual (Tanpa PO)
                  </Button>
                </div>
              ) : (
                <>
                  <Field>
                    <FieldLabel className="inline-flex items-center gap-2">
                      PO Pelanggan (Belum Terkonversi)
                      <InfoTooltip
                        label="Tentang pemilihan PO Pelanggan"
                        text="Hanya menampilkan PO Pelanggan berstatus Diterima atau Validasi pada PT aktif. Konversi bersifat idempotent sehingga satu PO tidak akan menghasilkan SO ganda."
                      />
                    </FieldLabel>
                    <OptionSelect
                      label="PO Pelanggan yang belum terkonversi"
                      value={resolvedSelectedPoId}
                      placeholder="Pilih PO Pelanggan untuk melihat detailnya"
                      searchable
                        searchPlaceholder="Cari nomor PO atau pelanggan…"
                      options={convertiblePos.map((po) => {
                        const customerCode = customerById.get(po.customer_id)?.code
                        return {
                          value: String(po.id),
                          label: `${po.po_number} · ${customerName(po.customer_id)} · ${tanggal(po.date)} (${rupiah(po.total_amount)})`,
                          keywords: customerCode ? [customerCode] : undefined,
                        }
                      })}
                      onChange={handleSelectPo}
                    />
                    <FieldDescription>
                      {convertiblePos.length} PO Pelanggan siap ditinjau dan
                      dikonversi menjadi Sales Order.
                    </FieldDescription>
                  </Field>

                  {!selectedPo ? (
                    <div className="flex flex-col gap-3">
                      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        Daftar PO Pelanggan Menunggu Konversi
                      </p>
                      <div className="overflow-hidden rounded-lg ring-1 ring-hairline">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>No. PO Pelanggan</TableHead>
                              <TableHead>Pelanggan</TableHead>
                              <TableHead>Tanggal PO</TableHead>
                              <TableHead>Kirim Diminta</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead className="text-right">Total</TableHead>
                              <TableHead className="text-right">Aksi</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {convertiblePos.map((po) => (
                              <TableRow
                                key={po.id}
                                className="cursor-pointer"
                                onClick={() => handleSelectPo(String(po.id))}
                              >
                                <TableCell className="tabular-nums font-semibold">
                                  {po.po_number}
                                </TableCell>
                                <TableCell>
                                  {customerName(po.customer_id)}
                                </TableCell>
                                <TableCell>{tanggal(po.date)}</TableCell>
                                <TableCell>
                                  {tanggal(po.requested_delivery_date)}
                                </TableCell>
                                <TableCell>
                                  <StatusBadge status={po.status} />
                                </TableCell>
                                <TableCell className="text-right font-medium tabular-nums">
                                  {rupiah(po.total_amount)}
                                </TableCell>
                                <TableCell className="text-right">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      handleSelectPo(String(po.id))
                                    }}
                                  >
                                    Pilih PO
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  ) : (
                    <>
                      <Separator />

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="tabular-nums text-base font-semibold text-foreground">
                            {selectedPo.po_number}
                          </span>
                          <StatusBadge status={selectedPo.status} />
                          <Badge variant="secondary">
                            {selectedPoLines.length} baris item
                          </Badge>
                        </div>
                        {onOpenCustomerPo && (
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            className="h-auto p-0 text-xs font-semibold"
                            onClick={() => onOpenCustomerPo(selectedPo.id)}
                          >
                            Buka halaman detail PO Pelanggan
                            <ArrowUpRight aria-hidden className="size-3.5" />
                          </Button>
                        )}
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="surface-inset flex flex-col gap-1 p-4 text-sm">
                          <p className="text-xs font-medium text-muted-foreground">
                            Pelanggan
                          </p>
                          <p className="font-semibold">
                            {customerName(selectedPo.customer_id)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Pelanggan eksternal
                            {customerById.get(selectedPo.customer_id)?.npwp
                              ? ` · NPWP ${customerById.get(selectedPo.customer_id)?.npwp}`
                              : ""}
                          </p>
                        </div>

                        <div className="surface-inset flex flex-col gap-1 p-4 text-sm">
                          <p className="text-xs font-medium text-muted-foreground">
                            Jadwal PO
                          </p>
                          <dl className="grid gap-1 text-xs">
                            <div>
                              <dt className="inline text-muted-foreground">
                                Tanggal PO:{" "}
                              </dt>
                              <dd className="inline font-medium text-foreground">
                                {tanggal(selectedPo.date)}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline text-muted-foreground">
                                Kirim diminta:{" "}
                              </dt>
                              <dd className="inline font-medium text-foreground">
                                {tanggal(selectedPo.requested_delivery_date)}
                              </dd>
                            </div>
                          </dl>
                        </div>

                        <div className="surface-inset flex flex-col gap-1 p-4 text-sm">
                          <p className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                            <Paperclip aria-hidden className="size-3.5" />
                            Lampiran PO
                          </p>
                          {selectedPo.attachment?.name ? (
                            <>
                              <p
                                className="truncate font-medium"
                                title={selectedPo.attachment.name}
                              >
                                {selectedPo.attachment.name}
                              </p>
                              <p className="text-xs text-muted-foreground tabular-nums">
                                {selectedPo.attachment.size_bytes != null
                                  ? `File terlampir · ${formatFileSize(
                                      selectedPo.attachment.size_bytes
                                    )}`
                                  : "File terlampir"}
                              </p>
                            </>
                          ) : (
                            <p className="text-xs text-muted-foreground">
                              Tidak ada lampiran.
                            </p>
                          )}
                        </div>

                        <div className="surface-inset flex flex-col gap-1 p-4 text-sm">
                          <p className="text-xs font-medium text-muted-foreground">
                            Tanggal SO otomatis
                          </p>
                          <p className="font-semibold">{tanggal(today())}</p>
                          <p className="text-xs text-muted-foreground">
                            Item, harga &amp; PPN disalin persis dari PO.
                          </p>
                        </div>
                      </div>

                      {selectedPoValidation && (
                        <div className="flex flex-col gap-3">
                          <div className="flex flex-col gap-1">
                            <h3 className="text-sm font-semibold">
                              Pemeriksaan Kelayakan Konversi
                            </h3>
                            <p className="text-xs text-muted-foreground">
                              Server akan memeriksa ulang item aktif, kecukupan
                              stok unit, dan tagihan jatuh tempo pelanggan saat
                              konversi dijalankan.
                            </p>
                          </div>
                          <div className="grid gap-3 md:grid-cols-3">
                            <FeasibilityCheck
                              ok={selectedPoValidation.priceOk}
                              title="Item & Harga Satuan"
                              detail={
                                selectedPoValidation.priceOk
                                  ? `Seluruh ${selectedPoLines.length} baris item aktif dengan harga satuan valid.`
                                  : `${selectedPoValidation.invalidPriceCount} baris memiliki item nonaktif atau harga tidak valid.`
                              }
                            />
                            <FeasibilityCheck
                              loading={balances.isPending}
                              ok={selectedPoValidation.stockOk}
                              title="Ketersediaan Stok Unit"
                              detail={
                                balances.isPending
                                  ? "Memeriksa saldo stok PT aktif…"
                                  : selectedPoValidation.stockOk
                                    ? "Stok unit saat ini mencukupi seluruh item pada PO."
                                    : `Stok kurang pada ${selectedPoValidation.stockShortages
                                        .slice(0, 2)
                                        .map(
                                          (s) =>
                                            `${s.label} (minta ${formatQty(s.requested)}, tersedia ${formatQty(s.available)} ${unitLabel(s.uom)})`
                                        )
                                        .join("; ")}${selectedPoValidation.stockShortages.length > 2 ? "…" : "."}`
                              }
                            />
                            <FeasibilityCheck
                              ok={selectedPoValidation.overdueOk}
                              title="Tagihan Jatuh Tempo"
                              detail={
                                selectedPoValidation.overdueOk
                                  ? "Pelanggan tidak memiliki invoice AR jatuh tempo yang belum lunas."
                                  : `Pelanggan memiliki ${selectedPoValidation.overdueCount} invoice jatuh tempo sebesar ${rupiah(centsToDecimal(selectedPoValidation.overdueTotalCents))}.`
                              }
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex flex-col gap-3">
                        <div className="flex flex-col gap-1">
                          <h3 className="text-sm font-semibold">
                            Rincian Item PO Pelanggan
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            Data item berikut akan langsung disalin ke Sales
                            Order tanpa perlu input manual ulang.
                          </p>
                        </div>
                        <div className="overflow-hidden rounded-lg ring-1 ring-hairline">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Item</TableHead>
                                <TableHead>Jumlah</TableHead>
                                {selectedPoSummary?.hasLineVat && (
                                  <TableHead>Kode PPN</TableHead>
                                )}
                                <TableHead className="text-right">
                                  Harga Satuan
                                </TableHead>
                                {selectedPoSummary?.hasLineVat && (
                                  <TableHead className="text-right">
                                    DPP
                                  </TableHead>
                                )}
                                {selectedPoSummary?.hasLineVat && (
                                  <TableHead className="text-right">
                                    PPN
                                  </TableHead>
                                )}
                                <TableHead className="text-right">
                                  Subtotal
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {selectedPoLines.map((line, idx) => {
                                const itemInfo = itemById.get(line.item_id)
                                return (
                                  <TableRow
                                    key={`${line.item_id}-${line.uom}-${idx}`}
                                  >
                                    <TableCell>
                                      <div className="flex flex-col gap-1">
                                        <span className="font-medium">
                                          {itemInfo
                                            ? `${itemInfo.sku} - ${itemInfo.name}`
                                            : `Item #${line.item_id}`}
                                        </span>
                                        {line.tax_reason && (
                                          <span className="text-xs text-muted-foreground">
                                            Override PPN: {line.tax_reason}
                                          </span>
                                        )}
                                      </div>
                                    </TableCell>
                                    <TableCell className="tabular-nums">
                                      {line.qty} {unitLabel(line.uom)}
                                    </TableCell>
                                    {selectedPoSummary?.hasLineVat && (
                                      <TableCell>
                                        <VatBadge
                                          code={line.tax_code}
                                          compact
                                        />
                                      </TableCell>
                                    )}
                                    <TableCell className="text-right tabular-nums">
                                      {rupiah(line.unit_price)}
                                    </TableCell>
                                    {selectedPoSummary?.hasLineVat && (
                                      <TableCell className="text-right tabular-nums">
                                        {line.dpp != null
                                          ? rupiah(line.dpp)
                                          : "-"}
                                      </TableCell>
                                    )}
                                    {selectedPoSummary?.hasLineVat && (
                                      <TableCell className="text-right tabular-nums">
                                        {line.tax_amount != null
                                          ? rupiah(line.tax_amount)
                                          : "-"}
                                      </TableCell>
                                    )}
                                    <TableCell className="text-right font-medium tabular-nums">
                                      {rupiah(line.subtotal)}
                                    </TableCell>
                                  </TableRow>
                                )
                              })}
                            </TableBody>
                          </Table>
                        </div>

                        {selectedPoSummary?.hasExemptLine && (
                          <p className="surface-inset px-4 py-3 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">
                              Catatan verifikasi SKU:
                            </span>{" "}
                            {POULTRY_EXEMPT_SKU_NOTE}
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </>
              )}

              <ErrorMessage error={convertAction.error} />
            </CardContent>

            {selectedPo && selectedPoSummary && (
              <CardFooter className="flex-wrap items-center justify-between gap-4">
                <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm tabular-nums">
                  <div>
                    <dt className="text-xs text-muted-foreground">Subtotal</dt>
                    <dd className="font-medium">
                      {rupiah(centsToDecimal(selectedPoSummary.subtotalCents))}
                    </dd>
                  </div>
                  {selectedPoSummary.hasLineVat && (
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Total DPP
                      </dt>
                      <dd className="font-medium">
                        {rupiah(centsToDecimal(selectedPoSummary.totalDppCents))}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      PPN Keluaran
                    </dt>
                    <dd className="font-medium">
                      {rupiah(centsToDecimal(selectedPoSummary.taxCents))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Total SO</dt>
                    <dd className="font-heading text-lg leading-6 font-semibold tracking-tight text-primary tabular-nums">
                      {rupiah(selectedPo.total_amount)}
                    </dd>
                  </div>
                </dl>
                <Button
                  type="button"
                  loading={convertAction.isPending}
                  onClick={handleConvertSelectedPo}
                >
                  <ShoppingBag aria-hidden data-icon="inline-start" />
                  Konversi PO ke Sales Order
                </Button>
              </CardFooter>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="manual" keepMounted>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Buat Sales Order Manual (Tanpa PO)</CardTitle>
                <Badge variant="outline">Tanpa PO Pelanggan</Badge>
              </div>
              <CardDescription>
                Gunakan formulir ini hanya untuk pesanan langsung pelanggan
                eksternal tanpa dokumen PO Pelanggan (misalnya order telepon,
                WhatsApp, atau walk-in). Jika PO Pelanggan sudah ada, konversi
                dari tab &ldquo;Dari PO Pelanggan&rdquo; agar tidak terjadi
                input ganda.
              </CardDescription>
            </CardHeader>
            <form
              onSubmit={handleSubmit((values) => {
                save.mutate(
                  {
                    path: "/sales-orders",
                    body: {
                      customer_id: Number(values.customer_id),
                      date: values.date,
                      items: values.items.map(
                        ({
                          item_id,
                          qty,
                          uom,
                          unit_price,
                          tax_code,
                          tax_reason,
                        }) => ({
                          item_id: Number(item_id),
                          qty,
                          uom,
                          unit_price,
                          tax_code,
                          ...(tax_reason.trim()
                            ? { tax_reason: tax_reason.trim() }
                            : {}),
                        })
                      ),
                    },
                  },
                  {
                    onSuccess: (result) => onSaved(result.data.id),
                  }
                )
              })}
            >
              <CardContent className="flex flex-col gap-6">
                {matchingUnconvertedPos.length > 0 && (
                  <Alert variant="warning">
                    <AlertTriangle aria-hidden />
                    <AlertTitle>
                      Pelanggan ini memiliki {matchingUnconvertedPos.length} PO
                      Pelanggan yang belum terkonversi
                    </AlertTitle>
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                      <span>
                        PO menunggu:{" "}
                        <span className="tabular-nums font-semibold text-foreground">
                          {matchingUnconvertedPos
                            .slice(0, 3)
                            .map((po) => po.po_number)
                            .join(", ")}
                          {matchingUnconvertedPos.length > 3 ? "…" : ""}
                        </span>
                        . Konversi dari PO Pelanggan untuk menghindari input
                        manual dobel, kecuali ini memang pesanan terpisah tanpa
                        PO.
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          handleSelectPo(String(matchingUnconvertedPos[0].id))
                          setMode("from_po")
                        }}
                      >
                        <FileAttachment aria-hidden data-icon="inline-start" />
                        Gunakan PO Pelanggan
                      </Button>
                    </AlertDescription>
                  </Alert>
                )}

                <FieldGroup className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!errors.customer_id}>
                    <div className="flex items-center justify-between gap-2">
                      <FieldLabel className="inline-flex items-center gap-2">
                        Pelanggan (Eksternal)
                        <InfoTooltip
                          label="Tentang pemilihan pelanggan"
                          text="Sales Order manual hanya menerima pelanggan eksternal tanpa PO Pelanggan. Sales Order intercompany dibuat lewat Konversi PO Intercompany."
                        />
                      </FieldLabel>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs"
                        onClick={() => setCustomerDialogOpen(true)}
                      >
                        + Pelanggan Baru
                      </Button>
                    </div>
                    <FormSelect
                      control={control}
                      name="customer_id"
                      label="Pelanggan"
                      searchable
                      searchPlaceholder="Cari nama atau kode pelanggan…"
                      placeholder={
                        externalCustomers.length
                          ? "Pilih pelanggan eksternal"
                          : "Belum ada pelanggan eksternal"
                      }
                      options={externalCustomers.map((customer) => ({
                        value: String(customer.id),
                        label: customer.name,
                        keywords: customer.code ? [customer.code] : undefined,
                      }))}
                    />
                    {externalCustomers.length === 0 && (
                      <FieldDescription>
                        Tambahkan pelanggan eksternal terlebih dahulu lewat
                        tombol &ldquo;+ Pelanggan Baru&rdquo; di atas.
                      </FieldDescription>
                    )}
                    {errors.customer_id && (
                      <FieldError errors={[errors.customer_id]} />
                    )}
                  </Field>

                  <Field data-invalid={!!errors.date}>
                    <FieldLabel>Tanggal pesanan</FieldLabel>
                    <FormDatePicker
                      control={control}
                      name="date"
                      label="Tanggal pesanan"
                      placeholder="Pilih tanggal pesanan"
                    />
                    {errors.date && <FieldError errors={[errors.date]} />}
                  </Field>
                </FieldGroup>

                <Separator />

                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col gap-1">
                      <h3 className="inline-flex items-center gap-2 text-sm font-semibold">
                        Daftar item &amp; pajak (PPN)
                        <InfoTooltip
                          label="Aturan PPN Indonesia"
                          text="PPN Umum: 12% × DPP Nilai Lain (11/12) = 11% efektif. PPN Mewah: 12% × DPP penuh. PPN Dibebaskan (0%): default pakan, DOC, dan unggas hidup. Bukan Objek PPN: DPP & PPN Rp 0."
                        />
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {fields.length} item dalam pesanan manual ini · Hanya
                        menampilkan Barang Jualan aktif
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={fields.length >= 200}
                      onClick={() => append(defaultLine)}
                    >
                      <Plus aria-hidden data-icon="inline-start" /> Tambah Item
                    </Button>
                  </div>

                  <div className="flex flex-col gap-3">
                    {fields.map((field, index) => {
                      const lineError =
                        errors.items?.[index]?.item_id?.message ??
                        errors.items?.[index]?.qty?.message ??
                        errors.items?.[index]?.unit_price?.message ??
                        errors.items?.[index]?.tax_reason?.message
                      const currentLine = watchedItems[index]
                      const selectedItem = itemById.get(
                        Number(currentLine?.item_id)
                      )
                      const defaultCode = selectedItem
                        ? defaultItemTaxCode(selectedItem)
                        : null
                      const isOverride = Boolean(
                        defaultCode &&
                          currentLine?.tax_code &&
                          currentLine.tax_code !== defaultCode
                      )
                      const currentSubtotal = lineSubtotalCents(
                        currentLine?.qty ?? "",
                        currentLine?.unit_price ?? ""
                      )
                      const lineVat = computeVatCents(
                        currentSubtotal,
                        currentLine?.tax_code ?? "STANDARD"
                      )

                      return (
                        <div
                          key={field.id}
                          className="surface-inset flex flex-col gap-4 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-muted-foreground">
                                Item #{index + 1}
                              </span>
                              <VatBadge code={currentLine?.tax_code} compact />
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
                                <span className="text-muted-foreground">
                                  DPP{" "}
                                  <span className="font-medium text-foreground">
                                    {rupiah(
                                      centsToDecimalString(lineVat.dppCents)
                                    )}
                                  </span>
                                </span>
                                <span className="text-muted-foreground">
                                  PPN{" "}
                                  <span className="font-medium text-foreground">
                                    {rupiah(
                                      centsToDecimalString(lineVat.taxCents)
                                    )}
                                  </span>
                                </span>
                                <span className="font-semibold text-foreground">
                                  {rupiah(
                                    centsToDecimalString(lineVat.grossCents)
                                  )}
                                </span>
                              </div>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Hapus item ${index + 1}`}
                                disabled={fields.length === 1}
                                onClick={() => remove(index)}
                              >
                                <Trash2
                                  aria-hidden
                                  className="text-destructive"
                                />
                              </Button>
                            </div>
                          </div>
                          <FieldGroup className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(11rem,2.4fr)_minmax(4.5rem,0.8fr)_minmax(5rem,0.9fr)_minmax(7.5rem,1.2fr)_minmax(11rem,1.7fr)]">
                            <Field
                              data-invalid={!!errors.items?.[index]?.item_id}
                            >
                              <FieldLabel>Item</FieldLabel>
                              <FormSelect
                                control={control}
                                name={`items.${index}.item_id`}
                                label="Item"
                                placeholder="Pilih item"
                                searchable
                                searchPlaceholder="Cari item atau SKU…"
                                options={itemOptions}
                                afterChange={(value) => {
                                  const picked = sellableItems.find(
                                    (item) => item.id === Number(value)
                                  )
                                  const known = units.find(
                                    (entry) => entry === picked?.default_uom
                                  )
                                  if (known)
                                    setValue(`items.${index}.uom`, known)
                                  if (picked) {
                                    setValue(
                                      `items.${index}.tax_code`,
                                      defaultItemTaxCode(picked)
                                    )
                                    setValue(`items.${index}.tax_reason`, "")
                                  }
                                }}
                              />
                            </Field>
                            <Field data-invalid={!!errors.items?.[index]?.qty}>
                              <FieldLabel>Jumlah</FieldLabel>
                              <Input
                                required
                                inputMode="decimal"
                                aria-invalid={!!errors.items?.[index]?.qty}
                                {...register(`items.${index}.qty`)}
                              />
                            </Field>
                            <Field>
                              <FieldLabel>Satuan</FieldLabel>
                              <FormSelect
                                control={control}
                                name={`items.${index}.uom`}
                                label="Satuan"
                                options={units.map((u) => ({
                                  value: u,
                                  label: unitLabel(u),
                                }))}
                              />
                            </Field>
                            <Field
                              data-invalid={!!errors.items?.[index]?.unit_price}
                            >
                              <FieldLabel>Harga satuan (Rp)</FieldLabel>
                              <FormCurrencyInput
                                control={control}
                                name={`items.${index}.unit_price`}
                                required
                                placeholder="0"
                                ariaLabel="Harga satuan dalam Rupiah"
                              />
                            </Field>
                            <Field>
                              <FieldLabel>Kode pajak (PPN)</FieldLabel>
                              <FormSelect
                                control={control}
                                name={`items.${index}.tax_code`}
                                label="Kode pajak"
                                options={VAT_OPTIONS}
                              />
                            </Field>
                          </FieldGroup>

                          {isOverride && (
                            <Field
                              data-invalid={
                                !!errors.items?.[index]?.tax_reason
                              }
                              className="rounded-lg border-0 bg-warning-surface/70 p-3 ring-1 ring-warning-border ring-inset"
                            >
                              <FieldLabel>
                                Alasan perubahan pajak (override)
                              </FieldLabel>
                              <Input
                                required
                                maxLength={255}
                                placeholder={`Default item adalah ${defaultCode ? VAT_CODE_META[defaultCode].shortLabel : "-"}. Jelaskan alasan perubahan klasifikasi…`}
                                aria-invalid={
                                  !!errors.items?.[index]?.tax_reason
                                }
                                {...register(`items.${index}.tax_reason`)}
                              />
                              <FieldDescription>
                                Wajib dicatat untuk jejak audit pajak saat kode
                                PPN baris berbeda dari klasifikasi default SKU.
                              </FieldDescription>
                            </Field>
                          )}

                          {lineError && (
                            <p role="alert" className="text-xs text-destructive">
                              {lineError}
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {hasExemptLine && (
                    <p className="surface-inset px-4 py-3 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Catatan verifikasi SKU:
                      </span>{" "}
                      {POULTRY_EXEMPT_SKU_NOTE}
                    </p>
                  )}
                </div>

                <ErrorMessage error={save.error} />
              </CardContent>
              <CardFooter className="flex-wrap items-center justify-between gap-4">
                <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
                  <div>
                    <dt className="text-xs text-muted-foreground">Subtotal</dt>
                    <dd className="font-medium">
                      {rupiah(centsToDecimalString(totals.subtotal))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Total DPP</dt>
                    <dd className="font-medium">
                      {rupiah(centsToDecimalString(totals.dpp))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      PPN Keluaran
                    </dt>
                    <dd className="font-medium">
                      {rupiah(centsToDecimalString(totals.tax))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Estimasi total
                    </dt>
                    <dd className="font-heading text-lg leading-6 font-semibold tracking-tight text-primary tabular-nums">
                      {rupiah(centsToDecimalString(totals.total))}
                    </dd>
                  </div>
                </dl>
                <Button
                  type="submit"
                  loading={save.isPending}
                  disabled={!sellableItems.length || !externalCustomers.length}
                >
                  <Save aria-hidden data-icon="inline-start" />
                  Buat SO Manual (Tanpa PO)
                </Button>
              </CardFooter>
            </form>
          </Card>
        </TabsContent>
      </Tabs>

      <CreateCustomerDialog
        unit={unit}
        open={customerDialogOpen}
        onOpenChange={setCustomerDialogOpen}
        onCreated={(customerId) =>
          setValue("customer_id", String(customerId), { shouldValidate: true })
        }
      />
    </>
  )
}
