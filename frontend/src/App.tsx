import { Toaster } from "@/components/ui/sonner"
import { lazy, Suspense } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Refresh } from "reicon-react"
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
import { Skeleton } from "@/components/ui/skeleton"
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
    <main className="flex min-h-svh items-center justify-center bg-background p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <Brand />
          <CardDescription role="status">{label}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-9 w-1/2" />
        </CardContent>
      </Card>
    </main>
  )
}

function AppContent() {
  const session = useSession()
  if (session.isPending) return <FullScreenLoading label="Loading sessionâ€¦" />
  if (session.error && !session.data)
    return (
      <main className="flex min-h-svh items-center justify-center bg-background p-6">
        <Card className="w-full max-w-md">
          <CardHeader>
            <Brand />
            <CardTitle>Unable to load workspace</CardTitle>
            <CardDescription>
              Check that the Bangkit ERP API server is running and try again.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ErrorMessage error={session.error} />
          </CardContent>
          <CardFooter>
            <Button onClick={() => void session.refetch()}>
              <Refresh aria-hidden data-icon="inline-start" />
              Try again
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
      <Suspense fallback={<FullScreenLoading label="Loading workspaceâ€¦" />}>
        <AppContent />
      </Suspense>
    </QueryClientProvider>
  )
}

export default App
