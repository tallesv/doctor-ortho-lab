import { Link, useParams } from 'react-router'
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
import NoClinicNotice from '../NoClinicNotice'
import { toFormValues, type toPatientInput } from '../patientFormValues'

const FUTURE_TABS = ['anamnesis', 'documentation', 'reports', 'findings'] as const

function PatientRecord({ patient }: { patient: CenterPatient }) {
  const { t } = useTranslation('patients')
  const update = useUpdateCenterPatientMutation(patient.id)

  return (
    <>
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-gray-200 dark:border-gray-700">
        <button
          type="button"
          role="tab"
          aria-selected="true"
          className="border-b-2 border-sky-500 px-4 py-2 text-sm font-semibold text-sky-600 dark:text-sky-400"
        >
          {t('record.tabs.data')}
        </button>
        {FUTURE_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected="false"
            disabled
            className={cn('flex cursor-not-allowed flex-col items-start px-4 py-2 text-sm text-gray-400 dark:text-gray-500')}
          >
            {t(`record.tabs.${tab}`)}
            <span className="text-xs">{t('record.tabs.soon')}</span>
          </button>
        ))}
      </div>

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
        key={patient.personUpdatedAt ?? patient.id}
        defaultValues={toFormValues(patient)}
        original={patient}
        submitLabel={t('record.save')}
        onSubmit={(input: ReturnType<typeof toPatientInput>) => update.mutateAsync(input)}
      />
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
