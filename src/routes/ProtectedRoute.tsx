/**
 * SECURITY: this guard is a client-side navigation convenience only — it is NOT
 * a security boundary. The role it reads comes from a Firebase ID token claim
 * held in the browser, and anything it hides is still fully reachable by
 * calling the API directly. Every backend endpoint must independently verify
 * the Firebase ID token (signature, audience, expiry — e.g. ruby-jwt against
 * Google's JWKS) and re-derive the role server-side rather than trusting a
 * client-supplied role or identifier.
 *
 * See CLAUDE.md, "Auth & Roles": it is still unconfirmed whether the main Rails
 * app verifies Firebase ID tokens server-side today. If it does not, this
 * module's new endpoints must be built with proper verification from day one.
 * The 3-role model below is likewise provisional pending backend confirmation.
 */
import { Navigate, Outlet } from 'react-router'
import { useAuth } from '@/hooks/auth'
import type { Role } from '@/@types'

// eslint-disable-next-line react-refresh/only-export-components -- ROLE_HOME_PATH is reused by routes/index.tsx (Task 13) alongside this guard component
export const ROLE_HOME_PATH: Record<Role, string> = {
  documentation_center: '/centro',
  orthodontist: '/orto',
  admin: '/admin',
}

interface ProtectedRouteProps {
  allowedRoles: Role[]
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, role, loading } = useAuth()

  if (loading) {
    return null
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to={role ? ROLE_HOME_PATH[role] : '/login'} replace />
  }

  return <Outlet />
}
