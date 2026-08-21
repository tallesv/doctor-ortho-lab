import { useFileDelete, useFileUpload } from '@/hooks/useFileUpload'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import type { RealServiceOrder } from '@/@types'
import { REPORT_FIELDS } from './reportFields'
import AdminReportFileSlot from './AdminReportFileSlot'

interface AdminReportSectionProps {
  os: RealServiceOrder
}

export default function AdminReportSection({ os }: AdminReportSectionProps) {
  const uploadFile = useFileUpload()
  const deleteFile = useFileDelete()
  const updateServiceOrder = realServiceOrdersByBranchHooks.useUpdate()

  async function handleSend(field: 'reportSummaryUrl' | 'reportUrl', file: File) {
    const oldUrl = os[field]
    const path = `service-orders/${os.branchId}/${os.id}/reports/${crypto.randomUUID()}-${file.name}`
    const newUrl = await uploadFile.mutateAsync({ file, path })

    const otherField = field === 'reportUrl' ? 'reportSummaryUrl' : 'reportUrl'
    const bothPresentAfterThis = Boolean(os[otherField])

    const input: Partial<RealServiceOrder> =
      field === 'reportSummaryUrl' ? { reportSummaryUrl: newUrl } : { reportUrl: newUrl }
    if (bothPresentAfterThis) {
      input.status = 'answered'
    }

    await updateServiceOrder.mutateAsync({ id: os.id, input })

    if (oldUrl) {
      deleteFile.mutate(oldUrl)
    }
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        Relatório de Programação
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {REPORT_FIELDS.map(({ field, label }) => (
          <AdminReportFileSlot
            key={field}
            label={label}
            url={os[field]}
            onSend={(file) => handleSend(field, file)}
          />
        ))}
      </div>
    </div>
  )
}
