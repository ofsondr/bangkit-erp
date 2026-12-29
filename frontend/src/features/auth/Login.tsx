import { useState } from "react"
import { Eye, EyeOff, Moon, Sun } from "@/components/icons"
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
import { useLogin } from "@/lib/session"

const loginSchema = z.object({
  email: z.email("Masukkan alamat email yang valid.").max(150),
  password: z.string().min(1, "Masukkan kata sandi Anda.").max(255),
})

export function Login() {
  const login = useLogin()
  const { resolvedTheme, setTheme } = useTheme()
  const [showPassword, setShowPassword] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  })

  const isDark = resolvedTheme === "dark"

  return (
    <main className="flex min-h-svh flex-col bg-background">
      <header className="mx-auto flex h-16 w-full max-w-7xl items-center justify-end px-(--workspace-gutter)">
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label={isDark ? "Ubah ke mode terang" : "Ubah ke mode gelap"}
          title={isDark ? "Ubah ke mode terang" : "Ubah ke mode gelap"}
          onClick={() => setTheme(isDark ? "light" : "dark")}
        >
          {isDark ? <Sun aria-hidden /> : <Moon aria-hidden />}
        </Button>
      </header>

      <section className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-8 sm:px-6">
        <div className="flex justify-center">
          <Brand />
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <div className="mb-6 flex flex-col gap-1">
            <h1 className="text-2xl leading-snug font-semibold tracking-tight text-foreground">
              Masuk
            </h1>
            <p className="text-sm text-muted-foreground">
              Gunakan email kerja dan kata sandi Anda.
            </p>
          </div>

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
                  <FieldError id="login-email-error" errors={[errors.email]} />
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
              size="lg"
              className="w-full"
              loading={login.isPending}
            >
              Masuk
            </Button>
          </form>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Akses akun dikelola oleh Admin Holding &amp; Admin Unit.
        </p>
      </section>

      <footer className="mt-auto border-t border-border bg-card">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-center px-(--workspace-gutter) py-4 text-xs text-muted-foreground">
          <span>Bangkit ERP · Sistem Operasional Multi-Entitas</span>
        </div>
      </footer>
    </main>
  )
}
