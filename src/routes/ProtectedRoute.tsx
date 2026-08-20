/**
 * SECURITY: this guard is a client-side navigation convenience only — it is NOT
 * a security boundary. The role it reads comes from a REST lookup
 * (`GET /users/:firebaseId`) driven entirely by client-supplied data, and
 * anything it hides is still fully reachable by calling the API directly.
 * Confirmed: the backend does NOT verify the Firebase ID token server-side
 * today, and every endpoint identifies its subject purely by a client-supplied
 * `firebaseId`/`:id` parameter. This module's endpoints should still be built
 * with proper token verification (signature, audience, expiry — e.g. ruby-jwt
 * against Google's JWKS) from day one, re-deriving the role server-side rather
 * than trusting anything the client sends.
 *
 * See CLAUDE.md, "Auth & Roles" for the confirmed role model
 * (`user_type`/`admin` mapping).
 */
import { Navigate, Outlet } from 'react-router'
import { useAuth } from '@/hooks/auth'
import FullPageLoader from '@/components/FullPageLoader'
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
    return <FullPageLoader />
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to={role ? ROLE_HOME_PATH[role] : '/login'} replace />
  }

  return <Outlet />
}
