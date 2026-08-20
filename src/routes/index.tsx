import { Routes, Route, Navigate } from 'react-router'
import { useAuth } from '@/hooks/auth'
import FullPageLoader from '@/components/FullPageLoader'
import { ProtectedRoute, ROLE_HOME_PATH } from './ProtectedRoute'
import { GuestRoute } from './GuestRoute'
import DefaultLayout from '@/layout/DefaultLayout'
import LoginLayout from '@/layout/LoginLayout'
import LoginPage from '@/pages/Login'
import SignUpPage from '@/pages/SignUp'
import CentroOverviewPage from '@/pages/Centro/Overview'
import CentroServiceOrdersPage from '@/pages/Centro/ServiceOrders'
import CentroOrthodontistsPage from '@/pages/Centro/Orthodontists'
import CentroBranchesPage from '@/pages/Centro/Branches'
import CentroSettingsPage from '@/pages/Centro/Settings'
import OrtoReportsPage from '@/pages/Orto/Reports'
import OrtoSettingsPage from '@/pages/Orto/Settings'
import AdminQueuePage from '@/pages/Admin/Queue'
import AdminDocumentationCentersPage from '@/pages/Admin/DocumentationCenters'
import AdminOrthodontistsPage from '@/pages/Admin/Orthodontists'
import AdminReportsPage from '@/pages/Admin/Reports'
import AdminSettingsPage from '@/pages/Admin/Settings'
import NewServiceOrderPage from '@/pages/Centro/ServiceOrders/Nova'
import RealServiceOrderDetailPage from '@/pages/ServiceOrders/RealDetail'

function RootRedirect() {
  const { role, loading } = useAuth()
  if (loading) return <FullPageLoader />
  return <Navigate to={role ? ROLE_HOME_PATH[role] : '/login'} replace />
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />

      <Route element={<GuestRoute />}>
        <Route element={<LoginLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/sign-up" element={<SignUpPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['documentation_center']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/centro" element={<CentroOverviewPage />} />
          <Route path="/centro/ordens-de-servico" element={<CentroServiceOrdersPage />} />
          <Route path="/centro/ordens-de-servico/nova" element={<NewServiceOrderPage />} />
          <Route path="/centro/ordens-de-servico/:id" element={<RealServiceOrderDetailPage />} />
          <Route path="/centro/ortodontistas" element={<CentroOrthodontistsPage />} />
          <Route path="/centro/filiais" element={<CentroBranchesPage />} />
          <Route path="/centro/configuracoes" element={<CentroSettingsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['orthodontist']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/orto" element={<OrtoReportsPage />} />
          <Route path="/orto/:id" element={<RealServiceOrderDetailPage />} />
          <Route path="/orto/configuracoes" element={<OrtoSettingsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/admin" element={<AdminQueuePage />} />
          <Route path="/admin/centros-de-documentacao" element={<AdminDocumentationCentersPage />} />
          <Route path="/admin/ortodontistas" element={<AdminOrthodontistsPage />} />
          <Route path="/admin/relatorios" element={<AdminReportsPage />} />
          <Route path="/admin/relatorios/:id" element={<RealServiceOrderDetailPage />} />
          <Route path="/admin/configuracoes" element={<AdminSettingsPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
