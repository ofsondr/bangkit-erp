import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { Envelope, Refresh, Search, X } from "reicon-react"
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
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { DataTable } from "@/components/layout/DataTable"
import { OptionSelect } from "@/components/layout/OptionSelect"
import {
  EmptyState,
  ErrorMessage,
  Pagination,
} from "@/components/layout/feedback"
import type { List } from "@/features/p2p/queries"
import { getData } from "@/lib/api"
import { cn } from "@/lib/utils"
import { productLabels, tanggalWaktu } from "@/utils/format"

type Lead = {
  id: number
  name: string
  company: string | null
  email: string
  phone: string | null
  product: string
  message: string
  created_at: string
}

const columns: ColumnDef<Lead>[] = [
  {
    id: "buyer",
    header: "Buyer",
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="font-medium">{row.original.name}</span>
        {row.original.company && (
          <span className="text-xs text-muted-foreground">
            {row.original.company}
          </span>
        )}
      </div>
    ),
  },
  {
    id: "product",
    header: "Product",
    cell: ({ row }) => (
      <Badge variant="secondary">
        {productLabels[row.original.product] ?? row.original.product}
      </Badge>
    ),
  },
  {
    id: "contact",
    header: "Contact",
    cell: ({ row }) => (
      <div className="flex flex-col text-xs">
        <a
          href={`mailto:${row.original.email}`}
          className="font-medium underline-offset-4 hover:underline"
        >
          {row.original.email}
        </a>
        {row.original.phone && (
          <span className="text-muted-foreground">{row.original.phone}</span>
        )}
      </div>
    ),
  },
  {
    accessorKey: "message",
    header: "Inquiry",
    cell: ({ row }) => (
      <p className="max-w-md text-sm whitespace-normal">
        {row.original.message}
      </p>
    ),
  },
  {
    id: "received",
    header: "Received",
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground tabular-nums">
        {tanggalWaktu(row.original.created_at)}
      </span>
    ),
  },
]

export function LeadsPage() {
  const [draft, setDraft] = useState("")
  const [search, setSearch] = useState("")
  const [product, setProduct] = useState("all")
  const [page, setPage] = useState(1)

  const query = useQuery({
    queryKey: ["leads", search, product, page],
    queryFn: ({ signal }) =>
      getData<List<Lead>>("/leads", signal, {
        search: search || undefined,
        product: product === "all" ? undefined : product,
        page,
      }),
  })
  const hasFilter = Boolean(search) || product !== "all"

  return (
    <>
      <ErrorMessage error={query.error} />
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-1">
            <CardTitle>Commercial inquiries</CardTitle>
            <CardDescription>
              {query.data
                ? `${query.data.meta.total.toLocaleString("en-US")} incoming inquiries`
                : "B2B inquiries received via the public lead intake API"}
            </CardDescription>
          </div>
          <CardAction>
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                setSearch(draft.trim())
                setPage(1)
              }}
            >
              <OptionSelect
                label="Filter by product"
                className="w-36"
                value={product}
                options={[
                  { value: "all", label: "All products" },
                  { value: "LIVE_BIRD", label: "Live Bird" },
                  { value: "SBB", label: "SBB" },
                  { value: "SBL", label: "SBL" },
                  { value: "OTHER", label: "Other" },
                ]}
                onChange={(value) => {
                  setProduct(value || "all")
                  setPage(1)
                }}
              />
              <InputGroup className="w-56">
                <InputGroupInput
                  type="search"
                  aria-label="Search buyer, company, or email"
                  maxLength={100}
                  placeholder="Search buyer or company…"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    type="submit"
                    size="icon-xs"
                    aria-label="Search"
                  >
                    <Search aria-hidden />
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              {hasFilter && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDraft("")
                    setSearch("")
                    setProduct("all")
                    setPage(1)
                  }}
                >
                  <X aria-hidden data-icon="inline-start" />
                  Clear
                </Button>
              )}
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      disabled={query.isFetching}
                      onClick={() => void query.refetch()}
                      aria-label="Refresh leads"
                    />
                  }
                >
                  <Refresh
                    aria-hidden
                    className={cn(query.isFetching && "animate-spin")}
                  />
                </TooltipTrigger>
                <TooltipContent>Refresh inquiries</TooltipContent>
              </Tooltip>
            </form>
          </CardAction>
        </CardHeader>
        <CardContent flush>
          <DataTable
            rows={query.data?.data}
            columns={columns}
            loading={query.isPending}
          />
          {query.data?.data.length === 0 && (
            <EmptyState
              icon={Envelope}
              title={hasFilter ? "No matching inquiries" : "No inquiries yet"}
              description="Incoming B2B leads submitted to POST /api/v1/leads appear here."
              action={
                hasFilter ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setDraft("")
                      setSearch("")
                      setProduct("all")
                      setPage(1)
                    }}
                  >
                    Reset filters
                  </Button>
                ) : undefined
              }
            />
          )}
        </CardContent>
        {query.data && query.data.meta.last_page > 1 && (
          <CardFooter className="justify-end">
            <Pagination
              page={page}
              lastPage={query.data.meta.last_page}
              change={setPage}
            />
          </CardFooter>
        )}
      </Card>
    </>
  )
}
