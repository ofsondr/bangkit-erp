import { lazy, Suspense, useState } from "react"
import { WorkspaceLoading } from "@/components/layout/WorkspaceLoading"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  type BusinessUnit,
  type Role,
  hasFullAccess,
  hasHoldingAccess,
} from "@/lib/session"

const CustomersTab = lazy(() =>
  import("./CustomersTab").then((module) => ({ default: module.CustomersTab }))
)
const VendorsTab = lazy(() =>
  import("./VendorsTab").then((module) => ({ default: module.VendorsTab }))
)
const ItemsTab = lazy(() =>
  import("./ItemsTab").then((module) => ({ default: module.ItemsTab }))
)
const TermsTab = lazy(() =>
  import("./TermsTab").then((module) => ({ default: module.TermsTab }))
)
const UnitsTab = lazy(() =>
  import("./UnitsTab").then((module) => ({ default: module.UnitsTab }))
)
const UsersTab = lazy(() =>
  import("./UsersTab").then((module) => ({ default: module.UsersTab }))
)

export function MasterDataPage({
  role,
  units,
  activeUnit = null,
}: {
  role: Role
  units: BusinessUnit[]
  activeUnit?: number | null
}) {
  const full = hasFullAccess(role)
  const holding = hasHoldingAccess(role)
  const [tab, setTab] = useState("customers")

  return (
    <Tabs value={tab} onValueChange={setTab} className="gap-6">
      <TabsList aria-label="Bagian master data" className="h-auto flex-wrap">
        <TabsTrigger value="customers">Pelanggan</TabsTrigger>
        <TabsTrigger value="vendors">Vendor</TabsTrigger>
        <TabsTrigger value="items">Item &amp; PPN</TabsTrigger>
        <TabsTrigger value="terms">Termin Pembayaran</TabsTrigger>
        {holding && <TabsTrigger value="units">Unit Bisnis</TabsTrigger>}
        {full && <TabsTrigger value="users">Pengguna &amp; Peran</TabsTrigger>}
      </TabsList>

      <Suspense
        fallback={
          <WorkspaceLoading variant="table" label="Memuat data master…" />
        }
      >
        <TabsContent value="customers">
          <CustomersTab
            full={full}
            holding={holding}
            units={units}
            activeUnit={activeUnit}
          />
        </TabsContent>
        <TabsContent value="vendors">
          <VendorsTab full={full} holding={holding} units={units} />
        </TabsContent>
        <TabsContent value="items">
          <ItemsTab />
        </TabsContent>
        <TabsContent value="terms">
          <TermsTab canWrite={holding} />
        </TabsContent>
        {holding && (
          <TabsContent value="units">
            <UnitsTab canWrite={full} />
          </TabsContent>
        )}
        {full && (
          <TabsContent value="users">
            <UsersTab units={units} />
          </TabsContent>
        )}
      </Suspense>
    </Tabs>
  )
}
