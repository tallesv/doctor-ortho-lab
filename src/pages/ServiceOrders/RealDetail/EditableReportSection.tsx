import { useTranslation } from 'react-i18next'
import { useFileDelete, useFileUpload } from '@/hooks/useFileUpload'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import type { RealServiceOrder } from '@/@types'
import { REPORT_FIELDS, reportLinkAriaLabel } from './reportFields'
import EditableFileSlot from './EditableFileSlot'

interface EditableReportSectionProps {
  os: RealServiceOrder
}

export default function EditableReportSection({ os }: EditableReportSectionProps) {
  const { t } = useTranslation('serviceOrders')
  const uploadFile = useFileUpload()
  const deleteFile = useFileDelete()
  const updateServiceOrder = realServiceOrdersByBranchHooks.useUpdate()

  async function handleSend(field: 'reportSummaryUrl' | 'reportUrl', file: File) {
    const oldUrl = os[field]
    const path = `service-orders/${os.branchId}/${os.id}/reports/${crypto.randomUUID()}-${file.name}`
    const newUrl = await uploadFile.mutateAsync({ file, path })

    const input: Partial<RealServiceOrder> =
      field === 'reportSummaryUrl' ? { reportSummaryUrl: newUrl } : { reportUrl: newUrl }

    const updated = await updateServiceOrder.mutateAsync({ id: os.id, input })

    if (oldUrl) {
      deleteFile.mutate(oldUrl)
    }

    if (updated.reportUrl && updated.reportSummaryUrl && updated.status !== 'answered') {
      await updateServiceOrder.mutateAsync({
        id: os.id,
        input: { status: 'answered' },
      })
    }
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        {t('reports.title')}
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {REPORT_FIELDS.map(({ field, labelKey, linkTextKey }) => {
          const label = t(labelKey)
          const linkText = t(linkTextKey)
          return (
            <EditableFileSlot
              key={field}
              label={label}
              linkText={linkText}
              linkAriaLabel={reportLinkAriaLabel(linkText, label)}
              url={os[field]}
              onSend={(file) => handleSend(field, file)}
            />
          )
        })}
      </div>
    </div>
  )
}
