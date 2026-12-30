export type SsoProvider = {
  slug: string
  name: string
  abbr: string
  protocol: string
  domains: string[]
  redirectUrl?: string
}

const DEFAULT_SSO_PROVIDERS: SsoProvider[] = [
  {
    slug: "bangkit",
    name: "Bangkit Corporate SSO",
    abbr: "BK",
    protocol: "OIDC / SAML 2.0",
    domains: ["bangkit.co.id", "bangkitcorp.co.id"],
  },
  {
    slug: "microsoft",
    name: "Microsoft Entra ID",
    abbr: "MS",
    protocol: "OIDC",
    domains: ["microsoft.com"],
  },
  {
    slug: "google",
    name: "Google Workspace",
    abbr: "GW",
    protocol: "OIDC",
    domains: ["google.com"],
  },
  {
    slug: "okta",
    name: "Okta Enterprise",
    abbr: "OK",
    protocol: "SAML 2.0",
    domains: ["okta.com"],
  },
]

function isSsoProvider(value: unknown): value is SsoProvider {
  if (!value || typeof value !== "object") return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.slug === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.abbr === "string" &&
    typeof candidate.protocol === "string" &&
    Array.isArray(candidate.domains) &&
    candidate.domains.every((domain) => typeof domain === "string") &&
    (candidate.redirectUrl === undefined ||
      typeof candidate.redirectUrl === "string")
  )
}

function getConfiguredProviders(): SsoProvider[] {
  const raw = import.meta.env.VITE_SSO_PROVIDERS
  if (typeof raw !== "string" || !raw.trim()) {
    return DEFAULT_SSO_PROVIDERS
  }

  try {
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(isSsoProvider)
      if (valid.length > 0) return valid
    }
  } catch {
    // Fallback to default provider directory when env JSON is malformed
  }

  return DEFAULT_SSO_PROVIDERS
}

export function extractEmailDomain(email: string): string | null {
  const trimmed = email.trim().toLowerCase()
  const atIndex = trimmed.lastIndexOf("@")
  if (atIndex <= 0 || atIndex === trimmed.length - 1) return null
  const domain = trimmed.slice(atIndex + 1)
  return domain.includes(".") ? domain : null
}

export function resolveSsoProvider(email: string): SsoProvider | null {
  const domain = extractEmailDomain(email)
  if (!domain) return null

  const providers = getConfiguredProviders()
  return (
    providers.find((provider) =>
      provider.domains.some((item) => item.toLowerCase() === domain)
    ) ?? null
  )
}

function isSafeRedirectTarget(target: string): boolean {
  if (target.startsWith("/") && !target.startsWith("//")) return true
  try {
    const parsed = new URL(target)
    return parsed.protocol === "https:" || parsed.protocol === "http:"
  } catch {
    return false
  }
}

export function buildSsoRedirectUrl(
  provider: SsoProvider,
  email: string
): string | null {
  const configuredBase =
    typeof import.meta.env.VITE_SSO_REDIRECT_BASE === "string"
      ? import.meta.env.VITE_SSO_REDIRECT_BASE.trim().replace(/\/+$/, "")
      : ""

  const baseTarget =
    provider.redirectUrl?.trim() ||
    (configuredBase
      ? `${configuredBase}/${encodeURIComponent(provider.slug)}/redirect`
      : "")

  if (!baseTarget || !isSafeRedirectTarget(baseTarget)) return null

  const url = new URL(baseTarget, window.location.origin)
  url.searchParams.set("login_hint", email.trim().toLowerCase())
  url.searchParams.set("redirect", window.location.pathname || "/")
  return url.toString()
}

export function readSsoCallbackError(search: string): string | null {
  const params = new URLSearchParams(search)
  const raw = params.get("sso_error") ?? params.get("error_description")
  if (!raw) return null
  const cleaned = raw.trim().slice(0, 240)
  return cleaned || null
}
