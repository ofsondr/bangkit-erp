import { Toaster } from "@/components/ui/sonner"
import { lazy, Suspense } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Refresh } from "@/components/icons"
import { Brand } from "@/components/layout/Brand"
import { ErrorMessage } from "@/components/layout/feedback"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { useSession } from "@/lib/session"

const Login = lazy(() =>
  import("@/features/auth/Login").then((module) => ({ default: module.Login }))
)
const Workspace = lazy(() =>
  import("@/components/layout/Workspace").then((module) => ({
    default: module.Workspace,
  }))
)
const client = new QueryClient()

function FullScreenLoading({ label }: { label: string }) {
  return (
    <main
      aria-busy="true"
      className="flex min-h-svh items-center justify-center bg-background p-6"
    >
      <div
        role="status"
        aria-live="polite"
        className="flex items-center justify-center text-muted-foreground"
      >
        <Spinner size="lg" label={label} />
        <span className="sr-only">{label}</span>
      </div>
    </main>
  )
}

function AppContent() {
  const session = useSession()
  if (session.isPending) return <FullScreenLoading label="Memuat sesi…" />
  if (session.error && !session.data)
    return (
      <main className="flex min-h-svh items-center justify-center bg-background p-6">
        <Card className="w-full max-w-md">
          <CardHeader>
            <Brand />
            <CardTitle>Gagal memuat ruang kerja</CardTitle>
            <CardDescription>
              Pastikan server Bangkit ERP aktif, lalu coba lagi.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ErrorMessage error={session.error} />
          </CardContent>
          <CardFooter className="justify-end">
            <Button onClick={() => void session.refetch()}>
              <Refresh aria-hidden data-icon="inline-start" />
              Coba lagi
            </Button>
          </CardFooter>
        </Card>
      </main>
    )
  if (!session.data) return <Login />

  return (
    <Workspace user={session.data.user} units={session.data.business_units} />
  )
}

export function App() {
  return (
    <QueryClientProvider client={client}>
      <Toaster />
      <Suspense fallback={<FullScreenLoading label="Memuat ruang kerja…" />}>
        <AppContent />
      </Suspense>
    </QueryClientProvider>
  )
}

export default App
