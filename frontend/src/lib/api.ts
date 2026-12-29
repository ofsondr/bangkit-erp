import axios from "axios"

let activeUnit: number | null = null
let csrfToken = ""

export const api = axios.create({
  baseURL: "/api/v1",
  headers: { Accept: "application/json" },
})

export function setActiveUnit(unit: number | null) {
  activeUnit = unit
}

export function setCsrfToken(token: string) {
  csrfToken = token
}

api.interceptors.request.use(
  (config) => {
    if (activeUnit !== null && !config.headers.has("X-Business-Unit-Id")) {
      config.headers.set("X-Business-Unit-Id", String(activeUnit))
    }
    if (csrfToken) {
      config.headers.set("X-CSRF-TOKEN", csrfToken)
    }
    return config
  },
  undefined,
  { synchronous: true }
)

export function errorMessage(error: unknown) {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message ?? "Could not connect to the server."
  }
  return error instanceof Error ? error.message : "Something went wrong."
}

export function businessUnitHeaders(unit?: number) {
  return unit === undefined ? undefined : { "X-Business-Unit-Id": String(unit) }
}

export async function getData<T>(
  path: string,
  signal?: AbortSignal,
  params?: object,
  unit?: number
) {
  const { data } = await api.get<T>(path, {
    signal,
    params,
    headers: businessUnitHeaders(unit),
  })
  return data
}

export async function postData<T>(
  path: string,
  payload: unknown,
  unit?: number
) {
  const { data } = await api.post<T>(path, payload, {
    headers: businessUnitHeaders(unit),
  })
  return data
}

export async function putData<T>(
  path: string,
  payload: unknown,
  unit?: number
) {
  const { data } = await api.put<T>(path, payload, {
    headers: businessUnitHeaders(unit),
  })
  return data
}

export async function downloadBlob(
  path: string,
  filename: string,
  params?: object,
  unit?: number
) {
  const response = await api.get<Blob>(path, {
    responseType: "blob",
    params,
    headers: businessUnitHeaders(unit),
  })
  const url = URL.createObjectURL(response.data)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
