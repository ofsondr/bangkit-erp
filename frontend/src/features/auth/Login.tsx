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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
    <main className="relative flex min-h-svh flex-col items-center justify-center bg-background px-5 py-10">
      <div className="absolute top-4 right-4">
        <Button
          type="button"
          size="icon"
          variant="ghost"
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

      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <Brand />

        <Card className="w-full">
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>
              Use your work account to continue to Bangkit One.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit((values) => login.mutate(values))}
              className="flex flex-col gap-5"
            >
              <FieldGroup>
                <Field data-invalid={!!errors.email}>
                  <FieldLabel htmlFor="login-email">Email</FieldLabel>
                  <Input
                    id="login-email"
                    type="email"
                    required
                    placeholder="name@bangkit.example"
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
                  <InputGroup className="h-8 rounded-lg border border-input bg-transparent">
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
                size="lg"
                className="w-full"
                disabled={login.isPending}
              >
                {login.isPending && <Spinner data-icon="inline-start" />}
                {login.isPending ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-xs text-muted-foreground">Bangkit Corp ERP</p>
      </div>
    </main>
  )
}
