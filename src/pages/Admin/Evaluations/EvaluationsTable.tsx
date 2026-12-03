import { useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import Table from '@/components/Table'
import { useLabEvaluationsQuery } from '@/shared/api/LabEvaluations'
import { formatDateOnly } from '@/utils/formatDateOnly'
import { formatDateTime } from '@/utils/formatDateTime'
import type { LabEvaluationQueueItem, LabEvaluationStatus } from '@/@types'

type StatusFilter = LabEvaluationStatus | 'all'
const FILTERS: StatusFilter[] = ['requested', 'answered', 'all']

export default function EvaluationsTable() {
  const { t } = useTranslation(['admin', 'serviceOrders'])
  const [filter, setFilter] = useState<StatusFilter>('requested')
  const { data, isLoading, isError } = useLabEvaluationsQuery(filter === 'all' ? undefined : filter)

  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
        {t('evaluations.filter.label')}
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value as StatusFilter)}
          className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-800"
        >
          {FILTERS.map((option) => (
            <option key={option} value={option}>
              {t(`evaluations.filter.${option}`)}
            </option>
          ))}
        </select>
      </label>

      <Table<LabEvaluationQueueItem>
        columns={[
          {
            header: t('evaluations.columns.center'),
            cell: (evaluation) => evaluation.documentationCenter?.name ?? '—',
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: t('evaluations.columns.patient'),
            cell: (evaluation) => evaluation.patient.name,
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: t('evaluations.columns.takenOn'),
            cell: (evaluation) => formatDateOnly(evaluation.takenOn),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: t('evaluations.columns.opinion'),
            cell: (evaluation) => t(`serviceOrders:opinion.${evaluation.opinion}`),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: t('evaluations.columns.status'),
            cell: (evaluation) => t(`evaluations.status.${evaluation.status}`),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: t('evaluations.columns.requestedAt'),
            cell: (evaluation) => formatDateTime(evaluation.createdAt),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: t('evaluations.columns.answeredAt'),
            cell: (evaluation) => (evaluation.answeredAt ? formatDateTime(evaluation.answeredAt) : '—'),
            cellClassName: 'text-gray-900 dark:text-gray-100',
          },
          {
            header: '',
            cell: (evaluation) => (
              <Link
                to={`/admin/avaliacoes/${evaluation.id}`}
                className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                {t('evaluations.open')}
              </Link>
            ),
          },
        ]}
        data={data}
        getRowKey={(evaluation) => evaluation.id}
        isLoading={isLoading}
        isError={isError}
        errorText={t('evaluations.loadError')}
        emptyText={t('evaluations.empty')}
      />
    </div>
  )
}
