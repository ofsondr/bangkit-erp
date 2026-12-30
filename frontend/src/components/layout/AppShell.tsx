import type { ReactNode } from "react"
import { Logout, Moon, Sun } from "@/components/icons"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { useTheme } from "@/components/theme-provider"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/smoothui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { PageGuide } from "./PageGuide"
import { Sidebar, navigation, type Page } from "./Sidebar"

export function AppShell({
  title,
  roleLabel,
  page,
  pages,
  select,
  activeUnitLabel,
  unitSwitcher,
  notifications,
  loggingOut,
  logout,
  children,
}: {
  title: string
  roleLabel: string
  page: Page
  pages: Page[]
  select: (page: Page) => void
  activeUnitLabel?: string
  unitSwitcher: ReactNode
  notifications?: ReactNode
  loggingOut: boolean
  logout: () => void
  children: ReactNode
}) {
  const current = navigation[page]
  const { resolvedTheme, setTheme } = useTheme()
  const isDark = resolvedTheme === "dark"
  const initials = title
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase()
  const normTitle = title.trim().toLowerCase().replace(/[\s_-]+/g, " ")
  const normRole = roleLabel.trim().toLowerCase().replace(/[\s_-]+/g, " ")
  const showRoleSubtitle =
    Boolean(normRole) &&
    normTitle !== normRole &&
    !normTitle.includes(normRole) &&
    !normRole.includes(normTitle)

  return (
    <TooltipProvider delay={180}>
      <SidebarProvider className="bg-background print:block print:bg-white">
        <Sidebar pages={pages} active={page} onSelect={select} />
        <SidebarInset className="min-h-svh min-w-0 bg-background print:min-h-0 print:bg-white">
          <header
            data-screen-only
            className="sticky top-0 z-10 flex h-16 shrink-0 items-center border-b border-hairline bg-card"
          >
            <div className="mx-auto flex w-full max-w-7xl min-w-0 items-center justify-between gap-2 px-(--workspace-gutter) sm:gap-4">
              <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                <SidebarTrigger
                  aria-label="Buka navigasi"
                  className="-ml-1 shrink-0 md:hidden"
                />
                <Breadcrumb className="hidden min-w-0 md:block">
                  <BreadcrumbList className="flex-nowrap whitespace-nowrap">
                    <BreadcrumbItem className="hidden shrink-0 xl:inline-flex">
                      {current.group}
                    </BreadcrumbItem>
                    <BreadcrumbSeparator className="hidden shrink-0 xl:inline-flex" />
                    <BreadcrumbItem className="min-w-0">
                      <BreadcrumbPage className="truncate font-medium">
                        {current.label}
                      </BreadcrumbPage>
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb>
              </div>
              <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-2">
                {unitSwitcher}
                {notifications}
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={
                          isDark
                            ? "Ubah ke mode terang"
                            : "Ubah ke mode gelap"
                        }
                        onClick={() => setTheme(isDark ? "light" : "dark")}
                      />
                    }
                  >
                    {isDark ? <Sun aria-hidden /> : <Moon aria-hidden />}
                  </TooltipTrigger>
                  <TooltipContent>
                    Ubah ke mode {isDark ? "terang" : "gelap"}
                  </TooltipContent>
                </Tooltip>
                <Separator orientation="vertical" className="hidden h-5 data-vertical:self-center sm:block" />
                <div className="flex shrink-0 items-center gap-2 sm:pl-1">
                  <Avatar className="hidden sm:flex">
                    <AvatarFallback className="bg-secondary text-xs leading-4 font-semibold text-secondary-foreground">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                    <span className="max-w-36 truncate text-sm leading-5 font-medium text-ink-strong lg:max-w-44">
                      {title}
                    </span>
                    {showRoleSubtitle && (
                      <span className="max-w-36 truncate text-xs leading-4 text-muted-foreground lg:max-w-44">
                        {roleLabel}
                      </span>
                    )}
                  </div>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          size="icon"
                          variant="ghost"
                          loading={loggingOut}
                          onClick={logout}
                          aria-label="Keluar"
                        />
                      }
                    >
                      <Logout aria-hidden />
                    </TooltipTrigger>
                    <TooltipContent>Keluar</TooltipContent>
                  </Tooltip>
                </div>
              </div>
            </div>
          </header>
          <section
            aria-label="Konten ruang kerja"
            className="mx-auto flex w-full max-w-7xl min-w-0 flex-1 flex-col gap-6 px-(--workspace-gutter) py-6 sm:py-8 print:max-w-none print:p-0"
          >
            <div
              data-screen-only
              className="flex flex-wrap items-start justify-between gap-4"
            >
              <div className="flex flex-col gap-1">
                <h1 className="font-heading text-2xl leading-snug font-semibold tracking-tight text-ink-strong">
                  {current.title}
                </h1>
                <p className="text-sm leading-5 text-muted-foreground">
                  {current.description}
                </p>
              </div>
              <PageGuide page={page} />
            </div>
            <div key={page} className="page-enter flex min-w-0 flex-col gap-6">
              {children}
            </div>
          </section>
          <footer
            data-screen-only
            className="mt-auto border-t border-hairline bg-elevated"
          >
            <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-(--workspace-gutter) py-4 text-xs text-muted-foreground">
              <span>Bangkit ERP · Sistem Operasional Multi-Entitas</span>
              <span>
                {activeUnitLabel ? `${activeUnitLabel} · ` : ""}
                {current.group} · {current.label}
              </span>
            </div>
          </footer>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
