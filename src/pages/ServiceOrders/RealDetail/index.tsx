import { useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/hooks/auth'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import { getRealStatusLabel } from '@/utils/realServiceOrderStatus'
import { formatDateOnly } from '@/utils/formatDateOnly'
import type { Role } from '@/@types'
import EditableReportSection from './EditableReportSection'
import ReportSection from './ReportSection'
import ReadOnlyImagesSection from './ReadOnlyImagesSection'
import BackLink from '@/components/BackLink'
import FileLink from '@/components/FileLink'

const EXAM_FILES: {
  field: 'upperArch' | 'lowerArch' | 'profileTeleradiography'
}[] = [{ field: 'upperArch' }, { field: 'lowerArch' }, { field: 'profileTeleradiography' }]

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
  const { t } = useTranslation('serviceOrders')
  const { id = '' } = useParams()
  const { role } = useAuth()
  const { data: os, isLoading, isError } = realServiceOrdersByBranchHooks.useGet(id)

  if (isLoading) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">{t('loading', { ns: 'common' })}</p>
  }

  if (isError || !os) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink to={getBackPath(role)} />
        <p className="text-sm text-red-600 dark:text-red-400">{t('detail.loadError')}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <BackLink to={getBackPath(role, os.branchId)} />

      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
          {t('detail.title', { branch: os.branch.name })}
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {t('detail.subtitle', {
            name: os.orthodontist.name,
            email: os.orthodontist.email,
            number: os.orderNumber,
          })}
        </p>
      </div>

      {role === 'admin' ? <EditableReportSection os={os} /> : <ReportSection os={os} />}

      <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          {t('detail.request')}
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              {t('detail.patientName')}
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">{os.patientName}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              {t('detail.age')}
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">{os.age ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              {t('detail.dentition')}
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {t(`dentition.${os.dentition}`)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              {t('detail.opinion')}
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {t(`opinion.${os.opinion}`)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              {t('detail.sentOn')}
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {formatDateOnly(os.requestDate)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              {t('detail.status')}
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {getRealStatusLabel(os.status)}
            </dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
          {EXAM_FILES.map(({ field }) => {
            const url = os[field]
            return url ? (
              <FileLink key={field} href={url} variant="subtle">
                {t(`detail.examFiles.${field}`)}
              </FileLink>
            ) : null
          })}
        </div>
      </div>

      <ReadOnlyImagesSection os={os} />
    </div>
  )
}
