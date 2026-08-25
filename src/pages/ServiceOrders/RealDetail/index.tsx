import { useParams } from 'react-router'
import { useAuth } from '@/hooks/auth'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import { formatDateOnly } from '@/utils/formatDateOnly'
import type { RealDentition, RealPlanningOpinion } from '@/@types'
import EditableReportSection from './EditableReportSection'
import ReportSection from './ReportSection'
import ImagesSection from './ImagesSection'
import ReadOnlyImagesSection from './ReadOnlyImagesSection'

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

export default function RealServiceOrderDetailPage() {
  const { id = '' } = useParams()
  const { role, user } = useAuth()
  const { data: os, isLoading, isError } = realServiceOrdersByBranchHooks.useGet(id)

  if (isLoading) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">Carregando...</p>
  }

  // The backend does no server-side auth — every endpoint trusts the client
  // (see CLAUDE.md's "Auth & Roles" section). This is a frontend-only
  // convenience check, not a real security boundary: it stops an
  // orthodontist from viewing another orthodontist's order by editing the
  // URL, but a determined client could still call the API directly.
  const forbidden = Boolean(os) && role === 'orthodontist' && os!.orthodontist.firebaseId !== user?.uid

  if (isError || !os || forbidden) {
    return (
      <p className="text-sm text-red-600 dark:text-red-400">
        Não foi possível carregar a ordem de serviço.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          Assistente Automático - {os.branch.name}
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {os.orthodontist.name} · {os.orthodontist.email} · OS {os.orderNumber}
        </p>
      </div>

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
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          {os.upperArch && (
            <a
              href={os.upperArch}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Arco superior
            </a>
          )}
          {os.lowerArch && (
            <a
              href={os.lowerArch}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Arco inferior
            </a>
          )}
          {os.profileTeleradiography && (
            <a
              href={os.profileTeleradiography}
              target="_blank"
              rel="noreferrer"
              className="text-sky-600 hover:underline dark:text-sky-400"
            >
              📎 Telerradiografia
            </a>
          )}
        </div>
      </div>

      {role === 'admin' || role === 'orthodontist' ? (
        <EditableReportSection os={os} />
      ) : (
        <ReportSection os={os} />
      )}

      {role === 'admin' || role === 'orthodontist' ? (
        <ImagesSection os={os} />
      ) : (
        <ReadOnlyImagesSection os={os} />
      )}
    </div>
  )
}
