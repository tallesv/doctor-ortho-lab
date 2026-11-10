import { useTranslation } from 'react-i18next'
import type { RealServiceOrder } from '@/@types'
import FileLink from '@/components/FileLink'
import { REPORT_FIELDS, reportLinkAriaLabel } from './reportFields'

interface ReportSectionProps {
  os: RealServiceOrder
}

export default function ReportSection({ os }: ReportSectionProps) {
  const { t } = useTranslation('serviceOrders')
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        {t('reports.title')}
      </h2>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        {REPORT_FIELDS.map(({ field, labelKey, linkTextKey }) => {
          const label = t(labelKey)
          const linkText = t(linkTextKey)
          return (
            <div key={field}>
              <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                {label}
              </dt>
              <dd className="mt-1 text-sm">
                {os[field] ? (
                  <FileLink href={os[field]!} aria-label={reportLinkAriaLabel(linkText, label)}>
                    {linkText}
                  </FileLink>
                ) : (
                  <span className="text-gray-500 dark:text-gray-400">{t('awaitingUpload')}</span>
                )}
              </dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}
