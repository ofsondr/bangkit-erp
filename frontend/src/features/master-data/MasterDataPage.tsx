import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  type BusinessUnit,
  type Role,
  hasFullAccess,
  hasHoldingAccess,
} from "@/lib/session"
import { CustomersTab } from "./CustomersTab"
import { ItemsTab } from "./ItemsTab"
import { TermsTab } from "./TermsTab"
import { UnitsTab } from "./UnitsTab"
import { UsersTab } from "./UsersTab"
import { VendorsTab } from "./VendorsTab"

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
      <TabsList
        aria-label="Bagian master data"
        className="h-auto flex-wrap rounded-xl sm:rounded-full"
      >
        <TabsTrigger value="customers">Pelanggan</TabsTrigger>
        <TabsTrigger value="vendors">Vendor</TabsTrigger>
        <TabsTrigger value="items">Item &amp; PPN</TabsTrigger>
        <TabsTrigger value="terms">Termin Pembayaran</TabsTrigger>
        {holding && <TabsTrigger value="units">Unit Bisnis</TabsTrigger>}
        {full && <TabsTrigger value="users">Pengguna &amp; Peran</TabsTrigger>}
      </TabsList>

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
    </Tabs>
  )
}
