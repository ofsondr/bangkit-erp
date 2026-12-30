import { useState, type FormEvent } from "react"
import {
  AlertCircle,
  Eye,
  EyeOff,
  InfoCircle,
  ShieldCheck,
} from "@/components/icons"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"
import { Brand } from "@/components/layout/Brand"
import { ErrorMessage } from "@/components/layout/feedback"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
import { Separator } from "@/components/ui/separator"
import { useLogin } from "@/lib/session"
import { LoginBackdrop } from "./LoginBackdrop"
import {
  buildSsoRedirectUrl,
  extractEmailDomain,
  readSsoCallbackError,
  resolveSsoProvider,
} from "./sso"

const emailSchema = z.email("Masukkan alamat email kerja yang valid.").max(150)

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Masukkan kata sandi Anda.").max(255),
})

type LoginStep =
  | "credentials"
  | "sso-lookup"
  | "sso-confirm"
  | "password-fallback"

export function Login() {
  const login = useLogin()
  const [step, setStep] = useState<LoginStep>("credentials")
  const [showPassword, setShowPassword] = useState(false)
  const [ssoNoticeVisible, setSsoNoticeVisible] = useState(false)
  const [ssoRedirecting, setSsoRedirecting] = useState(false)
  const [fallbackFromSso, setFallbackFromSso] = useState(false)
  const [callbackError, setCallbackError] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? readSsoCallbackError(window.location.search)
      : null
  )

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  })

  const activeEmail = getValues("email").trim()
  const activeDomain = extractEmailDomain(activeEmail)
  const activeProvider = resolveSsoProvider(activeEmail)

  function routeByEmailDomain(rawEmail: string) {
    const trimmed = rawEmail.trim()
    const parsed = emailSchema.safeParse(trimmed)
    if (!parsed.success) {
      setError("email", {
        type: "manual",
        message:
          parsed.error.issues[0]?.message ??
          "Masukkan alamat email kerja yang valid.",
      })
      return
    }

    clearErrors()
    login.reset()
    setCallbackError(null)
    setValue("email", trimmed)
    setSsoNoticeVisible(false)
    setSsoRedirecting(false)

    if (resolveSsoProvider(trimmed)) {
      setFallbackFromSso(false)
      setStep("sso-confirm")
    } else {
      setFallbackFromSso(true)
      setStep("password-fallback")
    }
  }

  function handleSsoTrigger() {
    const currentEmail = getValues("email").trim()
    clearErrors()
    login.reset()
    setCallbackError(null)
    setSsoNoticeVisible(false)
    setSsoRedirecting(false)

    if (!currentEmail) {
      setStep("sso-lookup")
      return
    }

    routeByEmailDomain(currentEmail)
  }

  function handleSsoLookupSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    routeByEmailDomain(getValues("email"))
  }

  function handleSsoContinue() {
    if (!activeProvider) return
    const targetUrl = buildSsoRedirectUrl(activeProvider, activeEmail)
    if (targetUrl) {
      setSsoNoticeVisible(false)
      setSsoRedirecting(true)
      window.location.assign(targetUrl)
      return
    }
    setSsoNoticeVisible(true)
  }

  function handleBackToCredentials() {
    clearErrors()
    login.reset()
    setCallbackError(null)
    setSsoNoticeVisible(false)
    setSsoRedirecting(false)
    setFallbackFromSso(false)
    setStep("credentials")
  }

  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden bg-(--login-canvas) px-4 py-6">
      <LoginBackdrop />

      <section className="relative z-10 w-full max-w-sm">
        <div className="flex flex-col gap-4 rounded-2xl border-0 bg-card p-6 ring-1 ring-line shadow-(--shadow-overlay)">
          <div className="flex justify-center">
            <Brand compact />
          </div>
          {step === "credentials" && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1 text-center">
                <h1 className="font-heading text-xl leading-7 font-semibold tracking-tight text-ink-strong">
                  Masuk
                </h1>
                <p className="text-xs leading-4 text-balance text-muted-foreground">
                  Gunakan email kerja dan kata sandi atau SSO organisasi Anda.
                </p>
              </div>

              {callbackError && (
                <Alert variant="destructive" size="sm">
                  <AlertCircle aria-hidden />
                  <AlertDescription>{callbackError}</AlertDescription>
                </Alert>
              )}

              <form
                onSubmit={handleSubmit((values) => {
                  setCallbackError(null)
                  login.mutate(values)
                })}
                className="flex flex-col gap-3"
                noValidate
              >
                <FieldGroup className="gap-3">
                  <Field data-invalid={!!errors.email}>
                    <FieldLabel htmlFor="login-email">Email kerja</FieldLabel>
                    <Input
                      id="login-email"
                      type="email"
                      required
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
                    <InputGroup>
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
                  className="w-full"
                  loading={login.isPending}
                >
                  Masuk
                </Button>
              </form>

              <div className="flex items-center gap-3">
                <Separator className="flex-1" />
                <span className="text-xs leading-4 text-muted-foreground">
                  Atau masuk dengan
                </span>
                <Separator className="flex-1" />
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleSsoTrigger}
              >
                <ShieldCheck aria-hidden data-icon="inline-start" />
                Lanjutkan dengan SSO
              </Button>
            </div>
          )}

          {step === "sso-lookup" && (
            <form
              onSubmit={handleSsoLookupSubmit}
              className="flex flex-col gap-4"
              noValidate
            >
              <div className="flex flex-col items-center gap-2 text-center">
                <span
                  aria-hidden="true"
                  className="grid size-10 place-items-center rounded-full bg-secondary text-secondary-foreground ring-1 ring-primary/12 ring-inset"
                >
                  <ShieldCheck className="size-4" />
                </span>
                <div className="flex flex-col gap-1">
                  <h1 className="font-heading text-xl leading-7 font-semibold tracking-tight text-ink-strong">
                    Masuk dengan SSO
                  </h1>
                  <p className="text-xs leading-4 text-muted-foreground">
                    Masukkan email kerja Anda untuk mendeteksi penyedia
                    identitas organisasi.
                  </p>
                </div>
              </div>

              <Field data-invalid={!!errors.email}>
                <FieldLabel htmlFor="sso-email">Email kerja</FieldLabel>
                <Input
                  id="sso-email"
                  type="email"
                  required
                  autoFocus
                  placeholder="nama@bangkit.co.id"
                  autoComplete="username"
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? "sso-email-error" : undefined}
                  {...register("email")}
                />
                {errors.email && (
                  <FieldError id="sso-email-error" errors={[errors.email]} />
                )}
              </Field>

              <div className="flex flex-col gap-2">
                <Button type="submit" className="w-full">
                  Lanjutkan
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={handleBackToCredentials}
                >
                  Kembali ke masuk dengan kata sandi
                </Button>
              </div>
            </form>
          )}

          {step === "sso-confirm" && activeProvider && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col items-center gap-2 text-center">
                <span
                  aria-hidden="true"
                  className="grid size-10 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground ring-1 ring-primary-ring ring-inset shadow-(--shadow-edge)"
                >
                  {activeProvider.abbr}
                </span>
                <div className="flex flex-col gap-1">
                  <h1 className="font-heading text-xl leading-7 font-semibold tracking-tight text-ink-strong">
                    Masuk dengan {activeProvider.name}
                  </h1>
                  <p className="text-xs leading-4 text-muted-foreground">
                    Anda akan diarahkan ke penyedia identitas organisasi lalu
                    kembali ke Bangkit ERP.
                  </p>
                </div>
              </div>

              <div className="surface-inset flex items-center gap-3 p-3">
                <ShieldCheck
                  aria-hidden
                  className="size-4 shrink-0 text-primary"
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-sm leading-5 font-medium text-ink-strong">
                    {activeProvider.name}
                  </span>
                  <span className="truncate text-xs leading-4 text-muted-foreground">
                    {activeEmail} · {activeProvider.protocol}
                  </span>
                </div>
              </div>

              {ssoNoticeVisible && (
                <Alert variant="info" size="sm">
                  <InfoCircle aria-hidden />
                  <AlertDescription>
                    Penyedia identitas SSO belum terhubung pada lingkungan lokal
                    ini. Anda dapat masuk sementara dengan kata sandi akun.
                  </AlertDescription>
                </Alert>
              )}

              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  className="w-full"
                  loading={ssoRedirecting}
                  onClick={handleSsoContinue}
                >
                  Lanjutkan dengan {activeProvider.name}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    clearErrors()
                    login.reset()
                    setFallbackFromSso(false)
                    setStep("password-fallback")
                  }}
                >
                  Masuk dengan kata sandi
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={handleBackToCredentials}
                >
                  Gunakan email lain
                </Button>
              </div>
            </div>
          )}

          {step === "password-fallback" && (
            <form
              onSubmit={handleSubmit((values) => login.mutate(values))}
              className="flex flex-col gap-4"
              noValidate
            >
              <input type="hidden" {...register("email")} />
              <div className="flex flex-col gap-1 text-center">
                <h1 className="font-heading text-xl leading-7 font-semibold tracking-tight text-ink-strong">
                  Selamat datang kembali
                </h1>
                <p className="truncate text-xs leading-4 font-medium text-muted-foreground">
                  {activeEmail}
                </p>
              </div>

              {fallbackFromSso && activeDomain && (
                <Alert variant="info" size="sm">
                  <InfoCircle aria-hidden />
                  <AlertDescription>
                    Domain {activeDomain} menggunakan autentikasi kata sandi
                    standar.
                  </AlertDescription>
                </Alert>
              )}

              <Field data-invalid={!!errors.password}>
                <FieldLabel htmlFor="fallback-password">Kata sandi</FieldLabel>
                <InputGroup>
                  <InputGroupInput
                    id="fallback-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoFocus
                    placeholder="Masukkan kata sandi"
                    autoComplete="current-password"
                    aria-invalid={!!errors.password}
                    aria-describedby={
                      errors.password ? "fallback-password-error" : undefined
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
                    id="fallback-password-error"
                    errors={[errors.password]}
                  />
                )}
              </Field>

              <ErrorMessage error={login.error} />

              <div className="flex flex-col gap-2">
                <Button
                  type="submit"
                  className="w-full"
                  loading={login.isPending}
                >
                  Masuk
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  onClick={handleBackToCredentials}
                >
                  Gunakan email lain
                </Button>
              </div>
            </form>
          )}
          <p className="border-t border-hairline pt-3 text-center text-xs leading-4 text-muted-foreground">
            Akses akun dikelola oleh Admin Holding &amp; Admin Unit.
          </p>
        </div>
      </section>
    </main>
  )
}
