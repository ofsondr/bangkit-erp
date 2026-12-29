import { lazy, Suspense, useEffect, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Card, CardContent } from "@/components/ui/card"
import { setActiveUnit } from "@/lib/api"
import {
  type BusinessUnit,
  type Role,
  hasHoldingAccess,
  useLogout,
} from "@/lib/session"
import { roleLabels } from "@/utils/format"
import { AppShell } from "./AppShell"
import { BusinessUnitSwitcher } from "./BusinessUnitSwitcher"
import { ErrorMessage } from "./feedback"
import {
  NotificationBell,
  type ErpNotification,
} from "./NotificationBell"
import { navigation, type Page } from "./Sidebar"
import { WorkspaceLoading } from "./WorkspaceLoading"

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
const LeadsPage = lazy(() =>
  import("@/features/leads/LeadsPage").then((module) => ({
    default: module.LeadsPage,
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

export function Workspace({
  user,
  units,
}: {
  user: { name: string; role: Role }
  units: BusinessUnit[]
}) {
  const holding = hasHoldingAccess(user.role)
  const canMaster = holding || user.role === "ADMIN_UNIT"
  const [page, setPage] = useState<Page>(holding ? "aging" : "orders")
  const [unit, setUnit] = useState<number | null>(units[0]?.id ?? null)
  const [targetOrder, setTargetOrder] = useState<number | null>(null)
  const queryClient = useQueryClient()
  const logout = useLogout()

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
    setUnit(nextUnit)
  }

  function selectPage(nextPage: Page) {
    setTargetOrder(null)
    setPage(nextPage)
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
    setTargetOrder(orderId)
    setPage(targetPage)
  }

  function handleNotificationSelect(item: ErpNotification) {
    if (!item.business_unit_id || !item.entity_id) return
    const targetPage =
      item.entity_type === "IntercompanyOrder" ? "inbox" : "orders"
    openDocument(targetPage, item.business_unit_id, item.entity_id)
  }

  const visiblePages = (Object.keys(navigation) as Page[]).filter((entry) => {
    if (entry === "master") return canMaster
    return (
      holding ||
      (entry !== "archive" && entry !== "aging" && entry !== "leads")
    )
  })

  return (
    <AppShell
      title={user.name}
      roleLabel={roleLabels[user.role] ?? user.role}
      page={page}
      pages={visiblePages}
      select={selectPage}
      loggingOut={logout.isPending}
      logout={() => logout.mutate()}
      unitSwitcher={
        <BusinessUnitSwitcher
          units={units}
          active={unit}
          onChange={changeUnit}
        />
      }
      notifications={<NotificationBell onSelect={handleNotificationSelect} />}
    >
      <ErrorMessage error={logout.error} />
      <Suspense fallback={<WorkspaceLoading label="Loading page…" />}>
        {page === "aging" ? (
          <AgingPage
            units={units}
            role={user.role}
            onOpenOrder={(targetUnit, orderId) =>
              openDocument("orders", targetUnit, orderId)
            }
          />
        ) : page === "archive" ? (
          <ArchivePage />
        ) : page === "leads" ? (
          <LeadsPage />
        ) : page === "master" ? (
          <MasterDataPage role={user.role} units={units} />
        ) : unit === null ? (
          <Card>
            <CardContent>This account has no active business unit.</CardContent>
          </Card>
        ) : (
          <ProcurementPage
            key={`${unit}-${page}-${targetOrder ?? "list"}`}
            unit={unit}
            role={user.role}
            mode={page}
            initialSelected={
              page === "orders" || page === "inbox" ? targetOrder : null
            }
          />
        )}
      </Suspense>
    </AppShell>
  )
}
