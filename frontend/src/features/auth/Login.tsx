import { useState } from "react"
import { Eye, EyeOff, Moon, Sun } from "reicon-react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"
import { Brand } from "@/components/layout/Brand"
import { ErrorMessage } from "@/components/layout/feedback"
import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { useLogin } from "@/lib/session"

const loginSchema = z.object({
  email: z.email("Enter a valid email address.").max(150),
  password: z.string().min(1, "Enter your password.").max(255),
})

const scopeItems = [
  {
    code: "01",
    title: "Procure to Pay",
    detail: "Purchase requests, PO approvals, goods receipts, and AP aging.",
  },
  {
    code: "02",
    title: "Order to Cash",
    detail: "Sales orders, delivery orders, AR invoices, and payment receipts.",
  },
  {
    code: "03",
    title: "Multi-Unit Governance",
    detail: "Isolated PT accounting context with holding-level oversight.",
  },
] as const

export function Login() {
  const login = useLogin()
  const { theme, setTheme } = useTheme()
  const [showPassword, setShowPassword] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  })

  return (
    <main className="grid min-h-svh bg-background lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="hidden flex-col justify-between border-r border-brand-panel-border bg-brand-panel p-10 text-brand-panel-foreground lg:flex xl:p-14">
        <div className="flex items-center justify-between gap-4">
          <Brand tone="inverse" />
          <span className="rounded-md border border-brand-panel-border px-2.5 py-1 text-xs font-medium text-brand-panel-muted">
            Internal Portal
          </span>
        </div>

        <div className="my-auto flex max-w-lg flex-col gap-8 py-12">
          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold tracking-wider text-brand-panel-muted uppercase">
              Bangkit Group · Multi-Entity ERP
            </p>
            <h2 className="text-3xl leading-tight font-semibold tracking-tight text-brand-panel-foreground">
              Integrated poultry operations in one ledger.
            </h2>
            <p className="text-sm leading-relaxed text-brand-panel-muted">
              Centralized procurement, intercompany billing, deliveries, and
              receivables across all Bangkit business units.
            </p>
          </div>

          <dl className="divide-y divide-brand-panel-border border-y border-brand-panel-border">
            {scopeItems.map((item) => (
              <div
                key={item.code}
                className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3 py-3.5"
              >
                <dt className="pt-0.5 font-mono text-xs text-brand-panel-muted tabular-nums">
                  {item.code}
                </dt>
                <dd className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-brand-panel-foreground">
                    {item.title}
                  </span>
                  <span className="text-xs leading-relaxed text-brand-panel-muted">
                    {item.detail}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex items-center justify-between border-t border-brand-panel-border pt-4 text-xs text-brand-panel-muted">
          <span>Bangkit Corp</span>
          <span>Authorized personnel only</span>
        </div>
      </aside>

      <section className="flex min-h-svh flex-col justify-between bg-background px-5 py-6 sm:px-8">
        <header className="flex items-center justify-between gap-4">
          <div className="lg:hidden">
            <Brand compact />
          </div>
          <div className="ml-auto">
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="Toggle theme"
              onClick={() =>
                setTheme(
                  document.documentElement.classList.contains("dark")
                    ? "light"
                    : "dark"
                )
              }
            >
              {theme === "dark" ? <Sun aria-hidden /> : <Moon aria-hidden />}
            </Button>
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-[392px] flex-col gap-6 py-8">
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex flex-col gap-1 border-b border-border px-6 py-5">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                Sign in
              </h1>
              <p className="text-sm text-muted-foreground">
                Enter your work credentials to open your assigned workspace.
              </p>
            </div>

            <div className="px-6 py-6">
              <form
                onSubmit={handleSubmit((values) => login.mutate(values))}
                className="flex flex-col gap-5"
                noValidate
              >
                <FieldGroup>
                  <Field data-invalid={!!errors.email}>
                    <FieldLabel htmlFor="login-email">Work email</FieldLabel>
                    <Input
                      id="login-email"
                      type="email"
                      required
                      className="h-9"
                      placeholder="name@bangkit.co.id"
                      autoComplete="username"
                      aria-invalid={!!errors.email}
                      aria-describedby={
                        errors.email ? "login-email-error" : undefined
                      }
                      {...register("email")}
                    />
                    {errors.email && (
                      <FieldError
                        id="login-email-error"
                        errors={[errors.email]}
                      />
                    )}
                  </Field>

                  <Field data-invalid={!!errors.password}>
                    <FieldLabel htmlFor="login-password">Password</FieldLabel>
                    <InputGroup className="h-9">
                      <InputGroupInput
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        required
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        aria-invalid={!!errors.password}
                        aria-describedby={
                          errors.password ? "login-password-error" : undefined
                        }
                        {...register("password")}
                      />
                      <InputGroupAddon align="inline-end">
                        <InputGroupButton
                          type="button"
                          size="icon-xs"
                          aria-label={
                            showPassword ? "Hide password" : "Show password"
                          }
                          onClick={() => setShowPassword((current) => !current)}
                        >
                          {showPassword ? (
                            <EyeOff aria-hidden />
                          ) : (
                            <Eye aria-hidden />
                          )}
                        </InputGroupButton>
                      </InputGroupAddon>
                    </InputGroup>
                    {errors.password && (
                      <FieldError
                        id="login-password-error"
                        errors={[errors.password]}
                      />
                    )}
                  </Field>
                </FieldGroup>

                <ErrorMessage error={login.error} />

                <Button
                  type="submit"
                  size="xl"
                  className="w-full"
                  disabled={login.isPending}
                >
                  {login.isPending && <Spinner data-icon="inline-start" />}
                  {login.isPending ? "Signing in…" : "Sign in"}
                </Button>
              </form>
            </div>

            <div className="border-t border-border bg-muted/35 px-6 py-3.5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Access and business unit roles are managed by Holding &amp; Unit
                Administrators.
              </p>
            </div>
          </div>
        </div>

        <footer className="flex items-center justify-between text-xs text-muted-foreground lg:justify-end">
          <span className="lg:hidden">Bangkit Corp</span>
          <span>Bangkit ERP</span>
        </footer>
      </section>
    </main>
  )
}
