import { HelpCircle } from "reicon-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { Page } from "./Sidebar"

type GuideEntry = {
  title: string
  audience: string
  summary: string
  steps: string[]
  tips: string[]
}

const guides: Record<Exclude<Page, "o2cGuide">, GuideEntry> = {
  aging: {
    title: "AP Aging Dashboard Guide",
    audience: "Owner & Finance Holding",
    summary:
      "Monitor unpaid and partially paid vendor invoices across all four Bangkit Corp entities, grouped by due date urgency.",
    steps: [
      "Review any Purchase Orders awaiting your approval in the top widget and click Review or Approve.",
      "Switch between Real Cash Out (external vendors) and Intercompany (internal group billing) using the top tabs.",
      "Filter by All business units or narrow down to one specific PT, then use Export CSV or Copy WA for reporting.",
      "Inspect monthly spend per PT and top external vendors in the summary charts below the open invoices table.",
    ],
    tips: [
      "Real Cash Out excludes internal group transfers so you always see true cash leaving the group.",
      "Due dates are calculated automatically from each invoice date plus the PO payment terms (TOP).",
    ],
  },
  arAging: {
    title: "AR Aging Dashboard Guide",
    audience: "Owner, Finance Holding & Unit Teams",
    summary:
      "Track unpaid customer invoices for the active PT grouped into Current, 1–30, 31–60, and >60 days overdue buckets.",
    steps: [
      "Select the PT you want to review in the top Business unit switcher.",
      "Inspect total outstanding AR and bucket percentages in the top summary cards and chart.",
      "Review open AR invoices sorted by due date below, click Receipt to log a customer payment, or click any row to open its Sales Order.",
    ],
    tips: [
      "AR Aging always reflects the currently selected Active PT.",
      "Once an AR invoice is paid in full, it automatically clears from AR Aging.",
    ],
  },
  closing: {
    title: "Monthly Closing Guide",
    audience: "Owner, Finance Holding & Unit Teams",
    summary:
      "Review monthly AR and AP gross debit/credit activity for the active PT using temporary POC account mappings.",
    steps: [
      "Select the active PT in the top Business unit switcher and pick the target month (YYYY-MM).",
      "Inspect the four KPI summary cards and period totals table grouped by AR Invoice, AR Receipt, AP Invoice, and AP Payment.",
      "Click any summary card or use the filters to narrow down document-level entries below.",
    ],
    tips: [
      "SALES_GROSS and PURCHASES_GROSS are temporary gross POC mappings computed from saved documents.",
      "Opening balances, separate tax/VAT, COGS/HPP, bank reconciliation, permanent GL posting, and period locks are outside this POC.",
    ],
  },
  inventory: {
    title: "Inventory & Stock Guide",
    audience: "Admin Unit, Owner, Admin & View-Only Roles",
    summary:
      "Track real-time stock balances per site and warehouse, audit signed stock movements, and execute direct stock transfers.",
    steps: [
      "Review real-time balances in the Stock balances tab, filter by site, warehouse, or negative balances, and verify available quantities.",
      "Switch to Movement history to trace PO receipts, SO deliveries, returns, and stock transfers with signed quantities.",
      "Click Transfer stock (or Transfer on any positive balance row) to move stock within the active PT or across PTs (Owner/Admin).",
    ],
    tips: [
      "Admin Unit accounts can transfer stock between sites/warehouses within their active PT; cross-PT transfers require Owner or Admin access.",
      "Negative balances appear honestly when Sales Order deliveries are recorded before opening stock or Purchase Order receipts.",
      "Each transfer carries a unique UUID reference so retrying the same request never duplicates the movement.",
    ],
  },
  orders: {
    title: "Purchase Order Guide",
    audience: "Admin Unit, Approver, Finance & Owner",
    summary:
      "Create official external or intercompany Purchase Orders, run approval steps, print PT-branded PDFs, and track receipts, invoices, and payments.",
    steps: [
      "Select the active PT in the top Business unit switcher before creating or reviewing documents.",
      "Create a new PO or click Duplicate on an existing PO for repeat orders. Pick an Approved PR to auto-fill line items.",
      "Submit drafts for approval. Rejected POs show the rejection reason and can be updated via Revise & resubmit.",
      "Once approved, use Print PDF for a PT-branded copy or Export CSV to download filtered PO lists.",
      "Record Goods Receipts, Invoices, and Payments below the PO. Cash/COD terms or Advance Payment (DP) can be settled before full receipt with audit logging.",
    ],
    tips: [
      "Only PT Bangkit Mitra Unggas (Distribution) can issue intercompany POs to PT Bangkit Setia Sentosa Primatama, PT Gemilang Setia Sejahtera, or PT Mustika Mitra Mandiri.",
      "Each PT keeps its own independent PO numbering format and reset period.",
    ],
  },
  requests: {
    title: "Purchase Request Guide",
    audience: "Admin Unit & Approver",
    summary:
      "Capture internal farm or RPA purchasing requests before issuing a formal Purchase Order. Optional for urgent direct POs.",
    steps: [
      "Click New request, select the requested date, add item quantities and units (Sak, Kg, Box, Ekor, Pcs, Trip), and save as draft.",
      "Click Open on any request row to inspect the requested items and notes before taking action.",
      "Submit the draft so the unit Approver can review and Approve or Reject it.",
      "Once approved, the request appears in the Request reference dropdown when creating a new Purchase Order and auto-fills its line items.",
    ],
    tips: [
      "Converting an approved PR into a PO automatically marks the PR status as Converted to PO so it cannot be ordered twice.",
    ],
  },
  inbox: {
    title: "Intercompany Inbox Guide",
    audience:
      "PT Bangkit Setia Sentosa Primatama, PT Gemilang Setia Sejahtera & PT Mustika Mitra Mandiri",
    summary:
      "Displays approved intercompany Purchase Orders sent by PT Bangkit Mitra Unggas to the active production entity, with one-click conversion into a Sales Order.",
    steps: [
      "Select one of the principal production PTs in the top Business unit switcher.",
      "Browse incoming approved orders from PT Bangkit Mitra Unggas in the table.",
      "Click Open to inspect line items, or click Convert to SO to create the matching Sales Order in this PT.",
    ],
    tips: [
      "Converting an intercompany PO automatically registers the buyer PT as an intercompany customer and copies all line items and tax.",
      "Each intercompany PO can only be converted once.",
    ],
  },
  customers: {
    title: "Customers Guide",
    audience: "Admin Unit & Owner/Admin",
    summary:
      "Maintain customer records scoped per PT for Order to Cash transactions.",
    steps: [
      "Select the active PT in the top Business unit switcher.",
      "Click New customer to register an external buyer for the active PT.",
      "Use the channel filter to distinguish external buyers from intercompany PT customers.",
    ],
    tips: [
      "Intercompany customers are registered automatically when you convert an incoming intercompany PO into a Sales Order.",
    ],
  },
  salesOrders: {
    title: "Sales Orders Guide",
    audience: "Admin Unit, Finance Holding & Owner/Admin",
    summary:
      "Create external Sales Orders, convert approved intercompany POs, and drive the full Order to Cash lifecycle from Delivery to Payment Receipt.",
    steps: [
      "Click New sales order to create an external sale, or Convert PO to turn an approved intercompany PO into an SO.",
      "Open any Sales Order to record its Delivery Order (DO).",
      "From a delivered SO, either Issue AR invoice or Record return (before invoice).",
      "Once invoiced, record partial or full Payment Receipts until the invoice is Paid.",
    ],
    tips: [
      "Manual Sales Orders accept external customers only.",
      "Document numbers (SO, DO, RT, AR, RC) are generated automatically using each PT's numbering format.",
    ],
  },
  deliveries: {
    title: "Deliveries & Returns Guide",
    audience: "Admin Unit, Finance Holding & Owner/Admin",
    summary:
      "Manage Delivery Orders (DO) and full pre-invoice sales returns (RT) for the active PT.",
    steps: [
      "Click Record delivery to issue a DO for any open Sales Order.",
      "For deliveries marked Pending invoice, click Invoice to create an AR invoice or Return to record a full return before invoicing.",
      "Switch to the Returns before invoice tab to review all recorded sales returns and their reasons.",
    ],
    tips: [
      "Returns are only permitted before an AR invoice is issued, and permanently prevent invoicing that delivery.",
    ],
  },
  salesInvoices: {
    title: "AR Invoices Guide",
    audience: "Admin Unit, Finance Holding & Owner/Admin",
    summary:
      "Issue Accounts Receivable invoices from completed deliveries, monitor due dates, and track settlement progress.",
    steps: [
      "Click Issue AR invoice to bill any delivered (and unreturned) Sales Order.",
      "Filter by Unpaid, Partially paid, or Paid to focus on open receivables.",
      "Click Receipt on any open invoice to record an incoming customer payment.",
    ],
    tips: [
      "Invoice total automatically matches the linked Sales Order total.",
      "Due date must be on or after the invoice date.",
    ],
  },
  paymentReceipts: {
    title: "Payment Receipts Guide",
    audience: "Admin Unit, Finance Holding & Owner/Admin",
    summary:
      "Track all incoming customer payment receipts (RC) applied to Accounts Receivable invoices.",
    steps: [
      "Click Record receipt to log a partial or full payment against an open AR invoice.",
      "Use Fill remaining in the dialog to quickly settle the full outstanding balance.",
      "Click any row to open the linked Sales Order and full collection progress.",
    ],
    tips: [
      "Payment date must be on or after the invoice date, and total receipts cannot exceed the invoice total.",
    ],
  },
  archive: {
    title: "Legacy PO Archive Guide",
    audience: "Owner & Finance Holding",
    summary:
      "Read-only historical lookup for closed Purchase Orders imported from the previous Excel/Macro workflow.",
    steps: [
      "Type a legacy PO number or vendor name in the search box and press Search.",
      "Download Template CSV and click Import CSV to migrate closed historical Excel/Macro orders cleanly at cut-off.",
    ],
    tips: [
      "Legacy records are stored in an isolated archive table and never affect active AP Aging or new PO numbering.",
      "Open POs from cut-off are entered as active POs with their old number stored in Legacy PO number.",
    ],
  },
  leads: {
    title: "Leads Inbox Guide",
    audience: "Owner & Finance Holding",
    summary:
      "Review incoming B2B commercial inquiries received through the public lead intake API.",
    steps: [
      "Filter inquiries by product interest (Live Bird, SBB, SBL, Other) or search by buyer name, company, or email.",
      "Review the buyer contact details and volume request to follow up via PT Bangkit Mitra Unggas sales.",
    ],
    tips: [
      "External websites and landing pages can submit inquiries directly to POST /api/v1/leads.",
    ],
  },
  master: {
    title: "Master Data & User Management Guide",
    audience: "Admin Unit, Finance Holding & Owner/Admin",
    summary:
      "Maintain shared suppliers, poultry items, payment terms, PT legal profiles, and user roles directly in the ERP.",
    steps: [
      "Add or update external vendors in the Vendors tab. Internal PT vendors are protected from accidental deletion or linkage edits.",
      "Manage SKUs, categories, and default units (Sak, Kg, Box, Ekor, Pcs, Trip) in Items & UoM.",
      "Update PT letterhead addresses, NPWP, logos, and PO approval steps in Business units (Owner/Admin).",
      "Create accounts, assign PT scopes, toggle active status, or reset passwords in Users & roles (Owner/Admin).",
    ],
    tips: [
      "Deactivating a vendor or item hides it from new PO drafts while preserving historical transaction records.",
    ],
  },
}

export function InfoTooltip({
  text,
  label = "More information",
}: {
  text: string
  label?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          />
        }
      >
        <HelpCircle aria-hidden className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  )
}

export function PageGuide({ page }: { page: Page }) {
  if (page === "o2cGuide") return null
  const guide = guides[page]

  return (
    <Dialog>
      <Tooltip>
        <TooltipTrigger
          render={
            <DialogTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-screen-only
                />
              }
            />
          }
        >
          <HelpCircle aria-hidden data-icon="inline-start" />
          Guide
        </TooltipTrigger>
        <TooltipContent>Open step-by-step guide for this page</TooltipContent>
      </Tooltip>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <DialogTitle>{guide.title}</DialogTitle>
            <Badge variant="secondary">{guide.audience}</Badge>
          </div>
          <DialogDescription>{guide.summary}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Step-by-step
            </h3>
            <ol className="flex flex-col gap-2 text-sm">
              {guide.steps.map((step, index) => (
                <li key={step} className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
          <Separator />
          <div className="flex flex-col gap-1.5">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Key rules &amp; tips
            </h3>
            <ul className="flex list-disc flex-col gap-1.5 pl-4 text-sm text-muted-foreground">
              {guide.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        </div>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
