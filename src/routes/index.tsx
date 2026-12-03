import { Routes, Route, Navigate } from 'react-router'
import { useAuth } from '@/hooks/auth'
import FullPageLoader from '@/components/FullPageLoader'
import { ProtectedRoute, ROLE_HOME_PATH } from './ProtectedRoute'
import { GuestRoute } from './GuestRoute'
import DefaultLayout from '@/layout/DefaultLayout'
import LoginLayout from '@/layout/LoginLayout'
import LoginPage from '@/pages/Login'
import CentroServiceOrdersPage from '@/pages/Centro/ServiceOrders'
import CentroBranchesPage from '@/pages/Centro/Branches'
import AdminQueuePage from '@/pages/Admin/Queue'
import AdminDocumentationCentersPage from '@/pages/Admin/DocumentationCenters'
import AdminEvaluationDetailPage from '@/pages/Admin/Evaluations/Detail'
import AdminReportsPage from '@/pages/Admin/Reports'
import RealServiceOrderDetailPage from '@/pages/ServiceOrders/RealDetail'
import CadastrarOrtodontistaPage from '@/pages/Orthodontists/Cadastrar'
import HomePage from '@/pages/Home'
import CentroCreditsPage from '@/pages/Centro/Credits'
import CenterPatientsPage from '@/pages/Centro/Patients'
import NewCenterPatientPage from '@/pages/Centro/Patients/Novo'
import CenterPatientRecordPage from '@/pages/Centro/Patients/Ficha'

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
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['documentation_center', 'admin']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/home" element={<HomePage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['documentation_center']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/centro/pacientes" element={<CenterPatientsPage />} />
          <Route path="/centro/pacientes/novo" element={<NewCenterPatientPage />} />
          <Route path="/centro/pacientes/:id" element={<CenterPatientRecordPage />} />
          <Route path="/centro/ordens-de-servico" element={<CentroServiceOrdersPage />} />
          <Route path="/centro/ordens-de-servico/nova" element={<Navigate to="/centro/ordens-de-servico" replace />} />
          <Route path="/centro/ordens-de-servico/:id" element={<RealServiceOrderDetailPage />} />
          <Route path="/centro/ortodontistas" element={<CadastrarOrtodontistaPage />} />
          <Route path="/centro/filiais" element={<CentroBranchesPage />} />
          <Route path="/centro/creditos" element={<CentroCreditsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route element={<DefaultLayout />}>
          <Route path="/admin" element={<AdminQueuePage />} />
          <Route path="/admin/centros-de-documentacao" element={<AdminDocumentationCentersPage />} />
          <Route path="/admin/ortodontistas" element={<CadastrarOrtodontistaPage />} />
          <Route path="/admin/relatorios" element={<AdminReportsPage />} />
          <Route path="/admin/avaliacoes/:id" element={<AdminEvaluationDetailPage />} />
          <Route path="/admin/relatorios/:id" element={<RealServiceOrderDetailPage />} />
        </Route>
      </Route>

      <Route path="*" element={<RootRedirect />} />
    </Routes>
  )
}
