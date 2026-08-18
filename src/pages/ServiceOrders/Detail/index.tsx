import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { useAuth } from '@/hooks/auth'
import Button from '@/components/Button'
import {
  serviceOrderHooks,
  useMarkServiceOrderViewed,
  useSendReportMutation,
} from '@/shared/api/ServiceOrders'
import { getAdminStatusLabel, getCenterStatusLabel } from '@/utils/serviceOrderStatus'
import type { Dentition, PlanningOpinion } from '@/@types'

const DENTITION_LABEL: Record<Dentition, string> = {
  permanente: 'Permanente',
  mista: 'Mista',
  decidua: 'Decídua',
}

const PLANNING_OPINION_LABEL: Record<PlanningOpinion, string> = {
  ortodontico: 'Ortodôntico',
  orto_cirurgico: 'Orto-cirúrgico',
  ortopedico: 'Ortopédico',
}

export default function ServiceOrderDetailPage() {
  const { id = '' } = useParams()
  const { role } = useAuth()
  const { data: os, isLoading, isError } = serviceOrderHooks.useGet(id)
  const { mutate: markViewed } = useMarkServiceOrderViewed()

  useEffect(() => {
    // Only the Center clears its own "not visualized" signal — it tracks
    // whether the Center has seen Admin's change, not whether anyone has.
    if (os && role === 'documentation_center' && os.adminChanged) {
      markViewed(os.id)
    }
  }, [os, role, markViewed])

  if (isLoading) {
    return <p className="text-sm text-gray-500 dark:text-gray-400">Carregando...</p>
  }

  if (isError || !os) {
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
          Assistente Automático - {os.branchName}
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {os.orthodontistName} · {os.orthodontistEmail} · OS {os.number}
        </p>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Dados da requisição
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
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
              {PLANNING_OPINION_LABEL[os.planningOpinion]}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Enviado em
            </dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {new Date(os.createdAt).toLocaleDateString('pt-BR')}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
              Status
            </dt>
            {/* Admin needs the real 3-state status; "Enviado"/"Respondido" is a
                deliberate Center-facing simplification (see CLAUDE.md). */}
            <dd className="text-sm text-gray-900 dark:text-gray-100">
              {role === 'admin' ? getAdminStatusLabel(os.status) : getCenterStatusLabel(os.status)}
            </dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          <a
            href={os.files.upperArchScan}
            target="_blank"
            rel="noreferrer"
            className="text-sky-600 hover:underline dark:text-sky-400"
          >
            📎 Arco superior
          </a>
          <a
            href={os.files.lowerArchScan}
            target="_blank"
            rel="noreferrer"
            className="text-sky-600 hover:underline dark:text-sky-400"
          >
            📎 Arco inferior
          </a>
          <a
            href={os.files.cephalometric}
            target="_blank"
            rel="noreferrer"
            className="text-sky-600 hover:underline dark:text-sky-400"
          >
            📎 Telerradiografia
          </a>
        </div>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
          Relatório de Programação
        </h2>
        {role === 'admin' ? (
          <AdminReportSection serviceOrderId={os.id} />
        ) : (
          <ReadOnlyReportSection
            diagnosticReportUrl={os.diagnosticReportUrl}
            treatmentPlanReportUrl={os.treatmentPlanReportUrl}
          />
        )}
      </div>
    </div>
  )
}

interface ReadOnlyReportSectionProps {
  diagnosticReportUrl?: string
  treatmentPlanReportUrl?: string
}

function ReadOnlyReportSection({
  diagnosticReportUrl,
  treatmentPlanReportUrl,
}: ReadOnlyReportSectionProps) {
  const hasReports = Boolean(diagnosticReportUrl && treatmentPlanReportUrl)

  if (!hasReports) {
    return <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">Aguardando análise.</p>
  }

  return (
    <div className="mt-4 flex flex-col gap-2 text-sm">
      <a
        href={diagnosticReportUrl}
        target="_blank"
        rel="noreferrer"
        className="text-sky-600 hover:underline dark:text-sky-400"
      >
        Relatório de sumário diagnóstico
      </a>
      <a
        href={treatmentPlanReportUrl}
        target="_blank"
        rel="noreferrer"
        className="text-sky-600 hover:underline dark:text-sky-400"
      >
        Relatório de plano de tratamento
      </a>
    </div>
  )
}

function AdminReportSection({ serviceOrderId }: { serviceOrderId: string }) {
  const [diagnosticFile, setDiagnosticFile] = useState<File | null>(null)
  const [treatmentPlanFile, setTreatmentPlanFile] = useState<File | null>(null)
  const { mutate: sendReport, isPending } = useSendReportMutation()

  const canSend = Boolean(diagnosticFile && treatmentPlanFile)

  function handleSend() {
    if (!diagnosticFile || !treatmentPlanFile) return
    sendReport({
      id: serviceOrderId,
      diagnosticReportUrl: diagnosticFile.name,
      treatmentPlanReportUrl: treatmentPlanFile.name,
    })
  }

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label
          htmlFor="diagnosticReport"
          className="text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          Envio relatório segunda opinião de sumário diagnóstico
        </label>
        <input
          id="diagnosticReport"
          type="file"
          onChange={(event) => setDiagnosticFile(event.target.files?.[0] ?? null)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label
          htmlFor="treatmentPlanReport"
          className="text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          Envio relatório segunda opinião de plano de tratamento
        </label>
        <input
          id="treatmentPlanReport"
          type="file"
          onChange={(event) => setTreatmentPlanFile(event.target.files?.[0] ?? null)}
        />
      </div>
      <div className="flex justify-end">
        <Button type="button" onClick={handleSend} disabled={!canSend} isLoading={isPending}>
          {isPending ? 'Enviando...' : 'Enviar Relatórios'}
        </Button>
      </div>
    </div>
  )
}
