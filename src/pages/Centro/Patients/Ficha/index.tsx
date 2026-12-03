import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import {
  useCenterClinicQuery,
  useCenterPatientQuery,
  useUpdateCenterPatientMutation,
} from '@/shared/api/CenterPatients'
import { formatDateTime } from '@/utils/formatDateTime'
import { cn } from '@/utils/cn'
import type { CenterPatient } from '@/@types'
import CenterPatientForm from '../CenterPatientForm'
import DocumentsTab from './documents/DocumentsTab'
import NoClinicNotice from '../NoClinicNotice'
import { toFormValues, type toPatientInput } from '../patientFormValues'

const tabClass = (active: boolean) =>
  cn(
    'px-4 py-2 text-sm',
    active
      ? 'border-b-2 border-sky-500 font-semibold text-sky-600 dark:text-sky-400'
      : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100',
  )

function PatientRecord({ patient }: { patient: CenterPatient }) {
  const { t } = useTranslation('patients')
  const update = useUpdateCenterPatientMutation(patient.id)
  // `?data=YYYY-MM-DD` (e.g. from a notification) opens Documentação on that
  // date, also when the record is already mounted. It is applied once and then
  // dropped from the URL, so later re-renders never snap back to it.
  const [searchParams, setSearchParams] = useSearchParams()
  const dataParam = searchParams.get('data')
  const [jump, setJump] = useState<{ date: string } | undefined>(dataParam ? { date: dataParam } : undefined)
  const [tab, setTab] = useState<'data' | 'documentation'>(dataParam ? 'documentation' : 'data')
  const [seenParam, setSeenParam] = useState(dataParam)
  if (dataParam !== seenParam) {
    setSeenParam(dataParam)
    if (dataParam) {
      setJump({ date: dataParam })
      setTab('documentation')
    }
  }
  useEffect(() => {
    if (!dataParam) return
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('data')
        return next
      },
      { replace: true },
    )
  }, [dataParam, setSearchParams])

  return (
    <>
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-gray-200 dark:border-gray-700">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'data'}
          onClick={() => setTab('data')}
          className={tabClass(tab === 'data')}
        >
          {t('record.tabs.data')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected="false"
          disabled
          className="flex cursor-not-allowed flex-col items-start px-4 py-2 text-sm text-gray-400 dark:text-gray-500"
        >
          {t('record.tabs.anamnesis')}
          <span className="text-xs">{t('record.tabs.soon')}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'documentation'}
          onClick={() => setTab('documentation')}
          className={tabClass(tab === 'documentation')}
        >
          {t('record.tabs.documentation')}
        </button>
      </div>

      {tab === 'documentation' && <DocumentsTab patientId={patient.id} jump={jump} />}

      {/* Kept mounted (hidden) so unsaved edits survive a visit to Documentação. */}
      <div hidden={tab !== 'data'}>
        <div className="flex flex-col gap-4">
          {patient.personUpdatedBy && patient.personUpdatedAt && (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {t('record.lastEdit', {
                name: patient.personUpdatedBy.name,
                date: formatDateTime(patient.personUpdatedAt),
              })}
            </p>
          )}

          <CenterPatientForm
            // Remount with fresh values after a save refetches the record.
            // phone ids too: adding a phone may not touch the person's updated_at
            key={`${patient.personUpdatedAt ?? patient.id}:${patient.patientPhones.map((p) => p.id).join(',')}`}
            defaultValues={toFormValues(patient)}
            original={patient}
            submitLabel={t('record.save')}
            onSubmit={(input: ReturnType<typeof toPatientInput>) => update.mutateAsync(input)}
          />
        </div>
      </div>
    </>
  )
}

export default function CenterPatientRecordPage() {
  const { t } = useTranslation('patients')
  const { id } = useParams()
  const { data: clinic } = useCenterClinicQuery()
  const { data: patient, isLoading, isError } = useCenterPatientQuery(id)

  return (
    <div className="flex flex-col gap-4">
      <Link to="/centro/pacientes" className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400">
        {t('record.back')}
      </Link>
      {clinic === null ? (
        <NoClinicNotice />
      ) : isError ? (
        <p className="text-sm text-red-700 dark:text-red-300">{t('record.loadError')}</p>
      ) : isLoading || !patient ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">…</p>
      ) : (
        <>
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
            {patient.name}
            {patient.age !== null && (
              <span className="ml-2 text-base font-normal text-gray-500 dark:text-gray-400">
                {t('record.age', { age: patient.age })}
              </span>
            )}
          </h1>
          <PatientRecord patient={patient} />
        </>
      )}
    </div>
  )
}
