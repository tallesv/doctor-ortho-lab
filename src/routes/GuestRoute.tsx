import { Navigate, Outlet } from 'react-router'
import { useAuth } from '@/hooks/auth'
import FullPageLoader from '@/components/FullPageLoader'

export function GuestRoute() {
  const { user, loading } = useAuth()

  if (loading) {
    return <FullPageLoader />
  }

  if (user) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
