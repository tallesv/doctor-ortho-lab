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
import CentroBranchesPage from '@/pages/Centro/Branches'
import OrtoReportsPage from '@/pages/Orto/Reports'
import AdminQueuePage from '@/pages/Admin/Queue'
import AdminDocumentationCentersPage from '@/pages/Admin/DocumentationCenters'
import AdminReportsPage from '@/pages/Admin/Reports'
import NewServiceOrderPage from '@/pages/Centro/ServiceOrders/Nova'
import RealServiceOrderDetailPage from '@/pages/ServiceOrders/RealDetail'
import CadastrarOrtodontistaPage from '@/pages/Orthodontists/Cadastrar'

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
          <Route path="/centro/ortodontistas" element={<CadastrarOrtodontistaPage />} />
          <Route path="/centro/filiais" element={<CentroBranchesPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['orthodontist']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/orto" element={<OrtoReportsPage />} />
          <Route path="/orto/:id" element={<RealServiceOrderDetailPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/admin" element={<AdminQueuePage />} />
          <Route path="/admin/centros-de-documentacao" element={<AdminDocumentationCentersPage />} />
          <Route path="/admin/ortodontistas" element={<CadastrarOrtodontistaPage />} />
          <Route path="/admin/relatorios" element={<AdminReportsPage />} />
          <Route path="/admin/relatorios/:id" element={<RealServiceOrderDetailPage />} />
        </Route>
      </Route>
    </Routes>
  )
}
