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
} from "@/components/ui/sidebar"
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
  unitSwitcher: ReactNode
  notifications?: ReactNode
  loggingOut: boolean
  logout: () => void
  children: ReactNode
}) {
  const current = navigation[page]
  const { theme, setTheme } = useTheme()
  const initials = title
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase()

  return (
    <TooltipProvider delay={180}>
      <SidebarProvider className="bg-background print:block print:bg-white">
        <Sidebar pages={pages} active={page} onSelect={select} />
        <SidebarInset className="min-w-0 bg-background [--workspace-gutter:--spacing(4)] sm:[--workspace-gutter:--spacing(7)] print:bg-white">
          <header
            data-screen-only
            className="sticky top-0 z-10 flex h-16 shrink-0 items-center border-b border-border bg-card"
          >
            <div className="flex w-full min-w-0 items-center justify-between gap-3 px-4 sm:px-7">
              <div className="flex min-w-0 items-center gap-2.5">
                <SidebarTrigger
                  aria-label="Buka atau tutup navigasi"
                  className="-ml-1"
                />
                <Separator
                  orientation="vertical"
                  className="hidden h-4 md:block"
                />
                <Breadcrumb className="hidden md:block">
                  <BreadcrumbList>
                    <BreadcrumbItem>{current.group}</BreadcrumbItem>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <BreadcrumbPage className="font-medium">
                        {current.label}
                      </BreadcrumbPage>
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb>
              </div>
              <div className="flex min-w-0 items-center gap-2">
                {unitSwitcher}
                {notifications}
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Ganti tema tampilan"
                        onClick={() =>
                          setTheme(
                            document.documentElement.classList.contains("dark")
                              ? "light"
                              : "dark"
                          )
                        }
                      />
                    }
                  >
                    {theme === "dark" ? (
                      <Sun aria-hidden />
                    ) : (
                      <Moon aria-hidden />
                    )}
                  </TooltipTrigger>
                  <TooltipContent>
                    Ubah ke mode {theme === "dark" ? "terang" : "gelap"}
                  </TooltipContent>
                </Tooltip>
                <Separator orientation="vertical" className="h-5" />
                <div className="flex min-w-0 items-center gap-2.5 pl-1">
                  <Avatar>
                    <AvatarFallback className="bg-secondary text-xs font-semibold text-secondary-foreground">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="hidden min-w-0 flex-col leading-tight sm:flex">
                    <span className="max-w-32 truncate text-sm font-medium">
                      {title}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {roleLabel}
                    </span>
                  </div>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={loggingOut}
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
            className="mx-auto flex w-full max-w-7xl min-w-0 flex-1 flex-col gap-7 px-(--workspace-gutter) py-7 sm:py-8 print:max-w-none print:p-0"
          >
            <div
              data-screen-only
              className="flex flex-wrap items-start justify-between gap-3"
            >
              <div className="flex flex-col gap-1.5">
                <h1 className="text-2xl font-semibold tracking-[-0.025em] sm:text-[1.625rem]">
                  {current.title}
                </h1>
                <p className="text-sm text-muted-foreground">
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
            className="mt-auto border-t border-border/80 bg-card/60"
          >
            <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-(--workspace-gutter) py-3.5 text-xs text-muted-foreground">
              <span>Bangkit ERP · Sistem Operasional Multi-Entitas</span>
              <span>
                {current.group} · {current.label}
              </span>
            </div>
          </footer>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
