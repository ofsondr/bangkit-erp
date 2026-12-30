import { lazy, Suspense, useEffect, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { setActiveUnit } from "@/lib/api"
import {
  type BusinessUnit,
  type Role,
  canAccessOwnerDashboard,
  hasHoldingAccess,
  useLogout,
} from "@/lib/session"
import { formatCodeLabel, roleLabels } from "@/utils/format"
import { AppShell } from "./AppShell"
import { BusinessUnitSwitcher } from "./BusinessUnitSwitcher"
import { ErrorMessage } from "./feedback"
import {
  NotificationBell,
  type ErpNotification,
} from "./NotificationBell"
import { navigation, type Page } from "./Sidebar"
import {
  WorkspaceLoading,
  type WorkspaceLoadingVariant,
} from "./WorkspaceLoading"

const O2cGuide = lazy(() => import("@/features/o2c/O2cGuide"))

const OwnerDashboardPage = lazy(() =>
  import("@/features/dashboard/OwnerDashboardPage").then((module) => ({
    default: module.OwnerDashboardPage,
  }))
)
const AgingPage = lazy(() =>
  import("@/features/dashboard/AgingPage").then((module) => ({
    default: module.AgingPage,
  }))
)
const ArchivePage = lazy(() =>
  import("@/features/legacy-archive/ArchivePage").then((module) => ({
    default: module.ArchivePage,
  }))
)
const MasterDataPage = lazy(() =>
  import("@/features/master-data/MasterDataPage").then((module) => ({
    default: module.MasterDataPage,
  }))
)
const ProcurementPage = lazy(() =>
  import("@/features/p2p/ProcurementPage").then((module) => ({
    default: module.ProcurementPage,
  }))
)
const ArAgingPage = lazy(() =>
  import("@/features/o2c/ArAgingPage").then((module) => ({
    default: module.ArAgingPage,
  }))
)
const CustomersPage = lazy(() =>
  import("@/features/o2c/CustomersPage").then((module) => ({
    default: module.CustomersPage,
  }))
)
const CustomerPurchaseOrdersPage = lazy(() =>
  import("@/features/o2c/CustomerPurchaseOrdersPage").then((module) => ({
    default: module.CustomerPurchaseOrdersPage,
  }))
)
const SalesOrdersPage = lazy(() =>
  import("@/features/o2c/SalesOrdersPage").then((module) => ({
    default: module.SalesOrdersPage,
  }))
)
const DeliveriesPage = lazy(() =>
  import("@/features/o2c/DeliveriesPage").then((module) => ({
    default: module.DeliveriesPage,
  }))
)
const SalesInvoicesPage = lazy(() =>
  import("@/features/o2c/SalesInvoicesPage").then((module) => ({
    default: module.SalesInvoicesPage,
  }))
)
const PaymentReceiptsPage = lazy(() =>
  import("@/features/o2c/PaymentReceiptsPage").then((module) => ({
    default: module.PaymentReceiptsPage,
  }))
)
const InventoryPage = lazy(() =>
  import("@/features/inventory/InventoryPage").then((module) => ({
    default: module.InventoryPage,
  }))
)
const StockAdjustmentPage = lazy(() =>
  import("@/features/inventory/StockAdjustmentPage").then((module) => ({
    default: module.StockAdjustmentPage,
  }))
)
const ClosingPage = lazy(() =>
  import("@/features/closing/ClosingPage").then((module) => ({
    default: module.ClosingPage,
  }))
)

export function Workspace({
  user,
  units,
}: {
  user: { name: string; role: Role }
  units: BusinessUnit[]
}) {
  const holding = hasHoldingAccess(user.role)
  const ownerAccess = canAccessOwnerDashboard(user.role)
  const canMaster = holding || user.role === "ADMIN_UNIT"
  const [page, setPage] = useState<Page>(
    user.role === "OWNER" ? "ownerDashboard" : holding ? "aging" : "orders"
  )
  const [unit, setUnit] = useState<number | null>(units[0]?.id ?? null)
  const [targetOrder, setTargetOrder] = useState<number | null>(null)
  const [targetSalesOrder, setTargetSalesOrder] = useState<number | null>(null)
  const [targetCustomerPo, setTargetCustomerPo] = useState<number | null>(null)
  const queryClient = useQueryClient()
  const logout = useLogout()
  const activeUnitInfo = units.find((entry) => entry.id === unit)

  useEffect(() => {
    setActiveUnit(unit)
  }, [unit])

  function changeUnit(nextUnit: number) {
    if (nextUnit === unit) return
    void queryClient.cancelQueries({ queryKey: ["unit", unit] })
    void queryClient.invalidateQueries({
      queryKey: ["unit"],
      refetchType: "none",
    })
    setTargetOrder(null)
    setTargetSalesOrder(null)
    setTargetCustomerPo(null)
    setUnit(nextUnit)
  }

  function selectPage(nextPage: Page) {
    setTargetOrder(null)
    setTargetSalesOrder(null)
    setTargetCustomerPo(null)
    setPage(nextPage)
  }

  function openSalesOrder(salesOrderId: number) {
    setTargetOrder(null)
    setTargetCustomerPo(null)
    setTargetSalesOrder(salesOrderId)
    setPage("salesOrders")
  }

  function openCustomerPo(customerPoId: number) {
    setTargetOrder(null)
    setTargetSalesOrder(null)
    setTargetCustomerPo(customerPoId)
    setPage("customerPurchaseOrders")
  }

  function openDocument(
    targetPage: "orders" | "inbox",
    targetUnit: number,
    orderId: number
  ) {
    if (targetUnit !== unit) {
      void queryClient.cancelQueries({ queryKey: ["unit", unit] })
      void queryClient.invalidateQueries({
        queryKey: ["unit"],
        refetchType: "none",
      })
      setActiveUnit(targetUnit)
      setUnit(targetUnit)
    }
    setTargetSalesOrder(null)
    setTargetCustomerPo(null)
    setTargetOrder(orderId)
    setPage(targetPage)
  }

  function openUnitPage(targetPage: Page, targetUnit: number) {
    if (targetUnit !== unit) {
      void queryClient.cancelQueries({ queryKey: ["unit", unit] })
      void queryClient.invalidateQueries({
        queryKey: ["unit"],
        refetchType: "none",
      })
      setActiveUnit(targetUnit)
      setUnit(targetUnit)
    }
    setTargetOrder(null)
    setTargetSalesOrder(null)
    setTargetCustomerPo(null)
    setPage(targetPage)
  }

  function handleNotificationSelect(item: ErpNotification) {
    if (!item.business_unit_id || !item.entity_id) return
    const targetPage =
      item.entity_type === "IntercompanyOrder" ? "inbox" : "orders"
    openDocument(targetPage, item.business_unit_id, item.entity_id)
  }

  const visiblePages = (Object.keys(navigation) as Page[]).filter((entry) => {
    if (entry === "ownerDashboard") return ownerAccess
    if (entry === "master") return canMaster
    return holding || (entry !== "archive" && entry !== "aging")
  })

  const isCrossUnitPage =
    page === "ownerDashboard" ||
    page === "aging" ||
    page === "archive" ||
    page === "o2cGuide"

  return (
    <AppShell
      title={user.name}
      roleLabel={roleLabels[user.role] ?? formatCodeLabel(user.role)}
      page={page}
      pages={visiblePages}
      select={selectPage}
      activeUnitLabel={
        isCrossUnitPage
          ? "Lintas PT"
          : activeUnitInfo
            ? `${activeUnitInfo.code} - ${activeUnitInfo.name}`
            : undefined
      }
      loggingOut={logout.isPending}
      logout={() => logout.mutate()}
      unitSwitcher={
        isCrossUnitPage ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Badge variant="secondary" className="cursor-default">
                  Lintas PT
                </Badge>
              }
            />
            <TooltipContent>
              Halaman ini menampilkan data lintas seluruh PT (tidak terikat satu
              PT).
            </TooltipContent>
          </Tooltip>
        ) : (
          <BusinessUnitSwitcher
            units={units}
            active={unit}
            onChange={changeUnit}
          />
        )
      }
      notifications={<NotificationBell onSelect={handleNotificationSelect} />}
    >
      <ErrorMessage error={logout.error} />
      <Suspense
        fallback={
          <WorkspaceLoading
            label="Memuat halaman…"
            variant={
              page === "ownerDashboard" || page === "aging" || page === "arAging"
                ? ("dashboard" satisfies WorkspaceLoadingVariant)
                : page === "o2cGuide"
                  ? ("guide" satisfies WorkspaceLoadingVariant)
                  : ("table" satisfies WorkspaceLoadingVariant)
            }
          />
        }
      >
        {page === "ownerDashboard" ? (
          <OwnerDashboardPage
            onOpenOrder={(targetUnit, orderId) =>
              openDocument("orders", targetUnit, orderId)
            }
            onOpenUnitPage={openUnitPage}
            onOpenPage={selectPage}
          />
        ) : page === "o2cGuide" ? (
          <O2cGuide />
        ) : page === "aging" ? (
          <AgingPage
            units={units}
            role={user.role}
            onOpenOrder={(targetUnit, orderId) =>
              openDocument("orders", targetUnit, orderId)
            }
          />
        ) : page === "archive" ? (
          <ArchivePage />
        ) : page === "master" ? (
          <MasterDataPage role={user.role} units={units} activeUnit={unit} />
        ) : unit === null ? (
          <Card>
            <CardContent>Akun ini belum memiliki PT aktif.</CardContent>
          </Card>
        ) : page === "arAging" ? (
          <ArAgingPage
            key={`ar-aging-${unit}`}
            unit={unit}
            unitInfo={activeUnitInfo}
            role={user.role}
            onOpenSalesOrder={openSalesOrder}
          />
        ) : page === "closing" ? (
          <ClosingPage
            key={`closing-${unit}`}
            canClose={["OWNER", "SUPERADMIN", "ADMIN"].includes(user.role)}
            unit={unit}
            unitInfo={activeUnitInfo}
          />
        ) : page === "inventory" ? (
          <InventoryPage
            key={`inventory-${unit}`}
            unit={unit}
            unitInfo={activeUnitInfo}
            units={units}
            role={user.role}
          />
        ) : page === "stockAdjustment" ? (
          <StockAdjustmentPage
            key={`stock-adjustment-${unit}`}
            unit={unit}
            unitInfo={activeUnitInfo}
            units={units}
            role={user.role}
          />
        ) : page === "customers" ? (
          <CustomersPage
            key={`customers-${unit}`}
            unit={unit}
            unitInfo={activeUnitInfo}
            units={units}
            role={user.role}
            onOpenSalesOrder={openSalesOrder}
          />
        ) : page === "customerPurchaseOrders" ? (
          <CustomerPurchaseOrdersPage
            key={`customer-pos-${unit}-${targetCustomerPo ?? "list"}`}
            unit={unit}
            unitInfo={activeUnitInfo}
            role={user.role}
            initialSelected={targetCustomerPo}
            onOpenSalesOrder={openSalesOrder}
          />
        ) : page === "salesOrders" ? (
          <SalesOrdersPage
            key={`sales-orders-${unit}-${targetSalesOrder ?? "list"}`}
            unit={unit}
            unitInfo={activeUnitInfo}
            role={user.role}
            initialSelected={targetSalesOrder}
            onOpenCustomerPo={openCustomerPo}
          />
        ) : page === "deliveries" ? (
          <DeliveriesPage
            key={`deliveries-${unit}`}
            unit={unit}
            unitInfo={activeUnitInfo}
            role={user.role}
            onOpenSalesOrder={openSalesOrder}
          />
        ) : page === "salesInvoices" ? (
          <SalesInvoicesPage
            key={`sales-invoices-${unit}`}
            unit={unit}
            unitInfo={activeUnitInfo}
            role={user.role}
            onOpenSalesOrder={openSalesOrder}
          />
        ) : page === "paymentReceipts" ? (
          <PaymentReceiptsPage
            key={`payment-receipts-${unit}`}
            unit={unit}
            unitInfo={activeUnitInfo}
            role={user.role}
            onOpenSalesOrder={openSalesOrder}
          />
        ) : (
          <ProcurementPage
            key={`${unit}-${page}-${targetOrder ?? "list"}`}
            unit={unit}
            role={user.role}
            mode={page}
            initialSelected={
              page === "orders" || page === "inbox" ? targetOrder : null
            }
            onOpenSalesOrder={openSalesOrder}
          />
        )}
      </Suspense>
    </AppShell>
  )
}
