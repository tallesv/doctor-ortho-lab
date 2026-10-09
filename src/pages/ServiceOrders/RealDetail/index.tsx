import { useParams } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import { formatDateOnly } from '@/utils/formatDateOnly'
import type { RealDentition, RealPlanningOpinion, Role } from '@/@types'
import EditableReportSection from './EditableReportSection'
import ReportSection from './ReportSection'
import ReadOnlyImagesSection from './ReadOnlyImagesSection'
import BackLink from '@/components/BackLink'
import FileLink from '@/components/FileLink'

const DENTITION_LABEL: Record<RealDentition, string> = {
  permanent: 'Permanente',
  mixed: 'Mista',
  deciduous: 'Decídua',
}

const OPINION_LABEL: Record<RealPlanningOpinion, string> = {
  orthodontic: 'Ortodôntico',
  ortho_surgical: 'Orto-cirúrgico',
  orthopedic: 'Ortopédico',
}

const EXAM_FILES: {
  field: 'upperArch' | 'lowerArch' | 'profileTeleradiography'
  label: string
}[] = [
  { field: 'upperArch', label: 'Arco superior' },
  { field: 'lowerArch', label: 'Arco inferior' },
  { field: 'profileTeleradiography', label: 'Telerradiografia' },
]

const CENTRO_LIST_PATH = '/centro/ordens-de-servico'
const ADMIN_LIST_PATH = '/admin'

/**
 * Fixed "Voltar" target per role: Admin (incl. orthodontists) goes to Fila de Solicitações;
 * Centro goes to Ordens de Serviço with the OS's own branch preselected (or no branch when
 * the OS — and so its branch — is unknown, e.g. on a load error).
 */
function getBackPath(role: Role | null, branchId?: string): string {
  if (role === 'admin') return ADMIN_LIST_PATH
  return branchId
    ? `${CENTRO_LIST_PATH}?${new URLSearchParams({ branchId }).toString()}`
    : CENTRO_LIST_PATH
}

export default function RealServiceOrderDetailPage() {
  const { id = '' } = useParams()
  const { role } = useAuth()
  const { data: os, isLoading, isError } = realServiceOrdersByBranchHooks.useGet(id)

  if (isLoading) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">Carregando...</p>
  }

  if (isError || !os) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink to={getBackPath(role)} />
        <p className="text-sm text-red-600 dark:text-red-400">
          Não foi possível carregar a ordem de serviço.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <BackLink to={getBackPath(role, os.branchId)} />

      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Assistente Automático - {os.branch.name}
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {os.orthodontist.name} · {os.orthodontist.email} · OS {os.orderNumber}
        </p>
      </div>

      {role === 'admin' ? <EditableReportSection os={os} /> : <ReportSection os={os} />}

      <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Dados da requisição
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Nome do Paciente
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">{os.patientName}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Idade
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">{os.age ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Dentição
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {DENTITION_LABEL[os.dentition]}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Opinião de planejamento
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {OPINION_LABEL[os.opinion]}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Enviado em
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {formatDateOnly(os.requestDate)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Status
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {getRealStatusLabel(os.status)}
            </dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
          {EXAM_FILES.map(({ field, label }) => {
            const url = os[field]
            return url ? (
              <FileLink key={field} href={url} variant="subtle">
                {label}
              </FileLink>
            ) : null
          })}
        </div>
      </div>

      <ReadOnlyImagesSection os={os} />
    </div>
  )
}
