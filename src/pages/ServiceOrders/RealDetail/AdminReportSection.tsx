import { useState } from 'react'
import { toast } from 'sonner'
import { useFileUpload } from '@/hooks/useFileUpload'
import Button from '@/components/Button'
import FileUpload from '@/components/Form/FileUpload'

interface AdminReportSectionProps {
  branchId: string
  serviceOrderId: string
}

export default function AdminReportSection({
  branchId,
  serviceOrderId,
}: AdminReportSectionProps) {
  const [summaryReport, setSummaryReport] = useState<File | null>(null)
  const [treatmentPlanAlternative, setTreatmentPlanAlternative] = useState<File | null>(null)
  const [uploadError, setUploadError] = useState(false)
  const summaryUpload = useFileUpload()
  const treatmentPlanUpload = useFileUpload()

  const isSending = summaryUpload.isPending || treatmentPlanUpload.isPending
  const canSend = Boolean(summaryReport) && Boolean(treatmentPlanAlternative)

  async function handleSend() {
    if (!summaryReport || !treatmentPlanAlternative) return
    setUploadError(false)

    try {
      // Uploads are real (Firebase Storage); persistence is not. The real
      // ServiceOrder model has no report fields yet (see CLAUDE.md's Open
      // Decisions) — once they exist, add a mutation here to PATCH the two
      // resulting URLs onto the service order. Until then this is
      // upload-only and nothing is saved.
      await Promise.all([
        summaryUpload.mutateAsync({
          file: summaryReport,
          path: `service-orders/${branchId}/${serviceOrderId}/reports/${crypto.randomUUID()}-${summaryReport.name}`,
        }),
        treatmentPlanUpload.mutateAsync({
          file: treatmentPlanAlternative,
          path: `service-orders/${branchId}/${serviceOrderId}/reports/${crypto.randomUUID()}-${treatmentPlanAlternative.name}`,
        }),
      ])
    } catch {
      setUploadError(true)
      return
    }

    toast.success('Relatórios enviados com sucesso.')
    setSummaryReport(null)
    setTreatmentPlanAlternative(null)
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        Relatório de Programação
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <FileUpload
          label="Relatório do Sumário"
          value={summaryReport}
          onChange={setSummaryReport}
        />
        <FileUpload
          label="Alternativa do Plano de Tratamento"
          value={treatmentPlanAlternative}
          onChange={setTreatmentPlanAlternative}
        />
      </div>
      {uploadError && (
        <p className="mt-4 text-sm text-red-600 dark:text-red-400">
          Não foi possível enviar os relatórios. Tente novamente.
        </p>
      )}
      <div className="mt-4 flex justify-end">
        <Button type="button" disabled={!canSend} isLoading={isSending} onClick={handleSend}>
          {isSending ? 'Enviando...' : 'Enviar Relatórios'}
        </Button>
      </div>
    </div>
  )
}
