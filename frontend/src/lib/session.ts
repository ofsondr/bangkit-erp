import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import axios from "axios"
import { toast } from "sonner"
import {
  api,
  errorMessage,
  getData,
  postData,
  setActiveUnit,
  setCsrfToken,
} from "./api"

export type BusinessUnit = {
  id: number
  code: string
  name: string
  type: string
}
export type Role =
  | "OWNER"
  | "SUPERADMIN"
  | "ADMIN"
  | "FINANCE_HOLDING"
  | "ADMIN_UNIT"
  | "APPROVER"

export function hasFullAccess(role: Role) {
  return role === "OWNER" || role === "SUPERADMIN" || role === "ADMIN"
}

export function hasHoldingAccess(role: Role) {
  return hasFullAccess(role) || role === "FINANCE_HOLDING"
}

export function canAccessOwnerDashboard(role: Role) {
  return role === "OWNER" || role === "SUPERADMIN"
}
type Session = {
  user: {
    id: number
    name: string
    role: Role
    business_unit_id: number | null
  }
  business_units: BusinessUnit[]
  csrf_token: string
}

export function useSession() {
  return useQuery({
    queryKey: ["session"],
    queryFn: async ({ signal }) => {
      try {
        const session = await getData<Session>("/session", signal)
        setCsrfToken(session.csrf_token)
        return session
      } catch (error) {
        if (
          axios.isAxiosError(error) &&
          [401, 403].includes(error.response?.status ?? 0)
        )
          return null
        throw error
      }
    },
    retry: false,
  })
}

export function useLogin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      setCsrfToken((await getData<{ csrf_token: string }>("/csrf")).csrf_token)
      return postData<Session>("/session", credentials)
    },
    onSuccess: (session) => {
      setCsrfToken(session.csrf_token)
      client.setQueryData(["session"], session)
      toast.success(`Berhasil masuk sebagai ${session.user.name}`)
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}

export function useLogout() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api.delete<{ csrf_token: string }>("/session"),
    onSuccess: ({ data }) => {
      setCsrfToken(data.csrf_token)
      setActiveUnit(null)
      client.removeQueries({
        predicate: (query) => query.queryKey[0] !== "session",
      })
      client.setQueryData(["session"], null)
      toast.success("Berhasil keluar")
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })
}
