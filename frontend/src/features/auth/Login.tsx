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
  email: z.email("Masukkan alamat email yang valid.").max(150),
  password: z.string().min(1, "Masukkan kata sandi Anda.").max(255),
})

const scopeItems = [
  {
    code: "01",
    title: "Procure to Pay",
    detail: "Purchase Request, persetujuan PO, penerimaan barang, dan AP Aging.",
  },
  {
    code: "02",
    title: "Order to Cash",
    detail: "Sales Order, pengiriman, invoice AR, dan penerimaan pembayaran.",
  },
  {
    code: "03",
    title: "Kontrol Multi-Unit",
    detail: "Pencatatan terpisah per PT dengan pemantauan terpusat di Holding.",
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
      <aside className="hidden flex-col justify-between border-r border-brand-panel-border bg-brand-panel p-12 text-brand-panel-foreground lg:flex xl:p-16">
        <div className="flex items-center justify-between gap-4">
          <Brand tone="inverse" />
          <span className="rounded-full border border-brand-panel-border px-3 py-1 text-xs font-medium text-brand-panel-muted">
            Portal Internal
          </span>
        </div>

        <div className="my-auto flex max-w-md flex-col gap-9 py-12">
          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold tracking-wider text-brand-panel-muted uppercase">
              Bangkit Group · ERP Multi-Entitas
            </p>
            <h2 className="text-3xl leading-[1.15] font-semibold tracking-[-0.025em] text-brand-panel-foreground xl:text-[2.125rem]">
              Satu pencatatan untuk seluruh unit Bangkit.
            </h2>
            <p className="text-sm leading-relaxed text-brand-panel-muted">
              Pengadaan, pengiriman, penagihan, dan pemantauan piutang lintas
              unit bisnis.
            </p>
          </div>

          <dl className="divide-y divide-brand-panel-border border-y border-brand-panel-border">
            {scopeItems.map((item) => (
              <div
                key={item.code}
                className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3 py-4"
              >
                <dt className="pt-0.5 font-mono text-xs text-brand-panel-muted tabular-nums">
                  {item.code}
                </dt>
                <dd className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold text-brand-panel-foreground">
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
          <span>Khusus personel berwenang</span>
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
              aria-label="Ganti tema tampilan"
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

        <div className="mx-auto flex w-full max-w-[416px] flex-col gap-6 py-8">
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-col gap-1.5 border-b border-border/80 px-7 py-6">
              <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground">
                Masuk
              </h1>
              <p className="text-sm text-muted-foreground">
                Gunakan email kerja dan kata sandi Anda.
              </p>
            </div>

            <div className="px-7 py-7">
              <form
                onSubmit={handleSubmit((values) => login.mutate(values))}
                className="flex flex-col gap-6"
                noValidate
              >
                <FieldGroup>
                  <Field data-invalid={!!errors.email}>
                    <FieldLabel htmlFor="login-email">Email kerja</FieldLabel>
                    <Input
                      id="login-email"
                      type="email"
                      required
                      className="h-10"
                      placeholder="nama@bangkit.co.id"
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
                    <FieldLabel htmlFor="login-password">Kata sandi</FieldLabel>
                    <InputGroup className="h-10">
                      <InputGroupInput
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        required
                        placeholder="Masukkan kata sandi"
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
                            showPassword
                              ? "Sembunyikan kata sandi"
                              : "Tampilkan kata sandi"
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
                  {login.isPending ? "Sedang masuk…" : "Masuk"}
                </Button>
              </form>
            </div>

            <div className="border-t border-border/80 bg-muted/25 px-7 py-4">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Akses akun dikelola oleh Admin Holding &amp; Admin Unit.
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
