import { useState } from 'react'
import { useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import BackLink from '@/components/BackLink'
import { ApiError } from '@/client/api'
import { useFileDelete, useFileUpload } from '@/hooks/useFileUpload'
import { useLabEvaluationQuery, useUploadEvaluationReportMutation } from '@/shared/api/LabEvaluations'
import { CATEGORIES, SLOTS, useSlotLabel } from '@/pages/Centro/Patients/Ficha/documents/documentSlots'
import { isImageUrl } from '@/pages/Centro/Patients/Ficha/documents/isImageUrl'
import { formatDateOnly } from '@/utils/formatDateOnly'
import type { DocumentSlot, LabEvaluationDetail } from '@/@types'

const LINK_CLASS = 'text-sm font-medium text-sky-600 hover:underline dark:text-sky-400'
const REPORT_SLOTS = SLOTS.report
const REPORT_ACCEPT = 'image/*,application/pdf'

interface ReportsProps {
  evaluation: LabEvaluationDetail
}

function ReportsSection({ evaluation }: ReportsProps) {
  const { t } = useTranslation('admin')
  const slotLabel = useSlotLabel()
  const upload = useFileUpload()
  const removeFile = useFileDelete()
  const sendReport = useUploadEvaluationReportMutation(evaluation.id)
  const [busySlot, setBusySlot] = useState<DocumentSlot | null>(null)

  // Ao substituir, o arquivo anterior fica no Storage: as cópias já enviadas aos
  // dentistas (etapa 3a) apontam para a mesma URL. Órfão aceito, como no
  // useDeletePatientDocumentMutation.
  async function handleFile(slot: DocumentSlot, file: File) {
    setBusySlot(slot)
    let url: string | undefined
    try {
      url = await upload.mutateAsync({
        file,
        path: `lab-evaluations/${evaluation.id}/${crypto.randomUUID()}-${file.name}`,
      })
      await sendReport.mutateAsync({ slot, url })
    } catch (error) {
      // O toast de erro vem do hook. Se o upload ao Storage falhou, não há arquivo.
      // Só com resposta da API (ApiError) o relatório com certeza não foi gravado:
      // apaga o arquivo novo. Sem resposta (rede), o servidor pode tê-lo salvo: fica.
      if (url && error instanceof ApiError) await removeFile.mutateAsync(url).catch(() => {})
    } finally {
      setBusySlot(null)
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">{t('evaluations.detail.reports')}</h2>
      <ul className="flex flex-col gap-3">
        {REPORT_SLOTS.map((slot) => {
          const current = evaluation.documents.find((d) => d.category === 'report' && d.slot === slot)
          const label = slotLabel('report', slot)
          const action = current ? t('evaluations.detail.replace') : t('evaluations.detail.send')
          return (
            <li
              key={slot}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700"
            >
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{label}</span>
                {current ? (
                  <a
                    href={current.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${t('evaluations.detail.current')}: ${label}`}
                    className={LINK_CLASS}
                  >
                    {t('evaluations.detail.current')}
                  </a>
                ) : (
                  <span className="text-sm text-gray-500 dark:text-gray-400">{t('evaluations.detail.noFile')}</span>
                )}
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <span>{action}</span>
                <input
                  type="file"
                  accept={REPORT_ACCEPT}
                  aria-label={`${action}: ${label}`}
                  disabled={busySlot === slot}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) void handleFile(slot, file)
                  }}
                />
              </label>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function AdminEvaluationDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { t } = useTranslation(['admin', 'common', 'serviceOrders', 'patients'])
  const slotLabel = useSlotLabel()
  const { data: evaluation, isLoading, isError } = useLabEvaluationQuery(id)

  if (isLoading) return <p className="text-sm text-gray-500 dark:text-gray-400">{t('common:loading')}</p>
  if (isError || !evaluation) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink to="/admin" />
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('evaluations.detail.loadError')}
        </p>
      </div>
    )
  }

  const header: [string, string][] = [
    [t('evaluations.detail.patient'), evaluation.patient.name],
    [t('evaluations.detail.center'), evaluation.documentationCenter?.name ?? '—'],
    [t('evaluations.detail.takenOn'), formatDateOnly(evaluation.takenOn)],
    [t('evaluations.detail.dentition'), t(`serviceOrders:dentition.${evaluation.dentition}`)],
    [t('evaluations.detail.opinion'), t(`serviceOrders:opinion.${evaluation.opinion}`)],
    [t('evaluations.detail.status'), t(`evaluations.status.${evaluation.status}`)],
  ]

  return (
    <div className="flex flex-col gap-6">
      <BackLink to="/admin" />
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{t('evaluations.detail.title')}</h1>

      <dl className="grid gap-3 sm:grid-cols-3">
        {header.map(([term, value]) => (
          <div key={term}>
            <dt className="text-xs uppercase text-gray-500 dark:text-gray-400">{term}</dt>
            <dd className="text-sm text-gray-900 dark:text-gray-100">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="flex flex-col gap-4">
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
          {t('evaluations.detail.documentation')}
        </h2>
        {evaluation.documents.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400">{t('evaluations.detail.noDocuments')}</p>
        )}
        {CATEGORIES.filter((category) => evaluation.documents.some((d) => d.category === category)).map(
          (category) => (
            <div key={category} className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                {t(`patients:documents.categories.${category}`)}
              </h3>
              <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {evaluation.documents
                  .filter((d) => d.category === category)
                  .map((document) => {
                    const label = slotLabel(document.category, document.slot)
                    return (
                      <li
                        key={document.id}
                        className="flex flex-col gap-2 rounded-lg border border-gray-200 p-2 dark:border-gray-700"
                      >
                        <span className="text-xs text-gray-600 dark:text-gray-300">{label}</span>
                        {isImageUrl(document.url) && (
                          <a href={document.url} target="_blank" rel="noopener noreferrer">
                            <img
                              src={document.url}
                              alt={t('evaluations.detail.thumb', { label })}
                              className="h-28 w-full rounded object-cover"
                            />
                          </a>
                        )}
                        <a
                          href={document.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${t('evaluations.open')}: ${label}`}
                          className={LINK_CLASS}
                        >
                          {t('evaluations.open')}
                        </a>
                      </li>
                    )
                  })}
              </ul>
            </div>
          ),
        )}
      </section>

      <ReportsSection evaluation={evaluation} />
    </div>
  )
}
