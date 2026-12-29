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

const guides: Record<Page, GuideEntry> = {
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
    audience: "PT Bangkit Setia Sentosa Primatama, PT Gemilang Setia Sejahtera & PT Mustika Mitra Mandiri",
    summary:
      "Read-only inbox displaying approved intercompany Purchase Orders sent by PT Bangkit Mitra Unggas to the active production entity.",
    steps: [
      "Select one of the principal production PTs in the top Business unit switcher.",
      "Browse incoming approved orders from PT Bangkit Mitra Unggas in the table.",
      "Click Open on any order to inspect ordered quantities (Live Bird, SBB, or SBL), expected delivery date, and notes.",
    ],
    tips: [
      "Orders appear here automatically as soon as PT Bangkit Mitra Unggas approves them.",
      "This view is read-only to prevent accidental edits from the supplying unit.",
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
          How to use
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
