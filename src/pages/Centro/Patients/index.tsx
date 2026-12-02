import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import Table from '@/components/Table'
import { useCenterClinicQuery, useCenterPatientsQuery } from '@/shared/api/CenterPatients'
import { formatCpf } from '@/utils/cpf'
import type { CenterPatient } from '@/@types'
import NoClinicNotice from './NoClinicNotice'

const SEARCH_DEBOUNCE_MS = 300
const linkClass = 'font-medium text-sky-600 hover:underline dark:text-sky-400'

export default function CenterPatientsPage() {
  const { t } = useTranslation('patients')
  const { data: clinic, isError: clinicError } = useCenterClinicQuery()
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [search])

  const { data: patients, isLoading, isError } = useCenterPatientsQuery(clinic?.id, q)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{t('list.title')}</h1>
        <Link
          to="/centro/pacientes/novo"
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600"
        >
          {t('list.create')}
        </Link>
      </div>

      {clinic === null ? (
        <NoClinicNotice />
      ) : (
        <>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('list.search')}
            aria-label={t('list.search')}
            className="w-full max-w-md rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
          />
          <Table<CenterPatient>
            columns={[
              {
                header: t('list.columns.name'),
                cell: (p) => (
                  <Link to={`/centro/pacientes/${p.id}`} className={linkClass}>
                    {p.name}
                  </Link>
                ),
              },
              { header: t('list.columns.cpf'), cell: (p) => (p.cpf ? formatCpf(p.cpf) : '') },
              { header: t('list.columns.age'), cell: (p) => p.age ?? '' },
              { header: t('list.columns.phone'), cell: (p) => p.patientPhones[0]?.number ?? '' },
              { header: t('list.columns.requestingDentist'), cell: (p) => p.requestingDentist?.name ?? '' },
              { header: t('list.columns.registration'), cell: (p) => p.registrationNumber ?? '' },
            ]}
            data={patients}
            getRowKey={(p) => p.id}
            isLoading={isLoading || (clinic === undefined && !clinicError)}
            isError={isError || clinicError}
            errorText={t('list.loadError')}
            emptyText={t('list.empty')}
          />
        </>
      )}
    </div>
  )
}
