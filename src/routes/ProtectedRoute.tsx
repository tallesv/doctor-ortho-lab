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
