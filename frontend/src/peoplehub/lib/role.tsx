import { createContext, useContext, useMemo } from "react"
import { ME } from "@/peoplehub/mocks/people"
import { isAdminUser } from "@/lib/permissions"

export type Role = "admin" | "employee"

/**
 * Which view the sample-data People Hub pages show: the Admin view for Admins / Super Admins, otherwise the
 * employee view. It follows the signed-in user (the old "View as" switch is gone).
 */
type RoleCtx = { role: Role; user: typeof ME }
const Ctx = createContext<RoleCtx | null>(null)

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const role: Role = isAdminUser() ? "admin" : "employee"
  const value = useMemo(() => ({ role, user: ME }), [role])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useRole() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error("useRole must be used inside RoleProvider")
  return ctx
}
