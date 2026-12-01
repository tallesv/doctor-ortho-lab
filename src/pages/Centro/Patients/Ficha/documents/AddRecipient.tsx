import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import SearchSelect from '@/components/Form/SearchSelect'
import { useOrthodontistsQuery } from '@/shared/api/Users/useOrthodontistsQuery'
import { useUserClinicsQuery } from '@/shared/api/Users/useUserClinicsQuery'
import type { RealUser } from '@/@types'

interface Props {
  busy?: boolean
  /** `clinicId`/`clinicName` only when the dentist has more than one clinic to choose from. */
  onSubmit: (recipient: RealUser, clinicId: string | undefined, clinicName: string | undefined) => void
  onCancel: () => void
}

export default function AddRecipient({ busy, onSubmit, onCancel }: Props) {
  const { t } = useTranslation('patients')
  const { data: dentists = [], isLoading } = useOrthodontistsQuery()
  const [recipient, setRecipient] = useState<RealUser | null>(null)
  const [clinicId, setClinicId] = useState<string>('')
  const { data: clinics = [] } = useUserClinicsQuery(recipient ? String(recipient.id) : undefined)
  const chooseClinic = clinics.length > 1
  // Personal clinic comes first, and is the default.
  const effectiveClinic = chooseClinic ? (clinics.some((c) => c.id === clinicId) ? clinicId : clinics[0].id) : undefined

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
      <div className="min-w-56">
        <SearchSelect
          label={t('shipments.dentist')}
          options={dentists}
          getOptionKey={(o) => String(o.id)}
          getOptionLabel={(o) => o.name}
          getOptionSearchText={(o) => `${o.name} ${o.email}`}
          value={recipient}
          onChange={(o) => {
            setRecipient(o)
            setClinicId('')
          }}
          placeholder={t('shipments.select')}
          isLoading={isLoading}
        />
      </div>
      {chooseClinic && (
        <label className="flex flex-col gap-1 text-sm font-medium text-gray-700 dark:text-gray-300">
          {t('shipments.clinic')}
          <select
            value={effectiveClinic}
            onChange={(e) => setClinicId(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900"
          >
            {clinics.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        type="button"
        disabled={!recipient || busy}
        onClick={() =>
          recipient && onSubmit(recipient, effectiveClinic, clinics.find((c) => c.id === effectiveClinic)?.name)
        }
        className="rounded-md bg-sky-500 px-3 py-2 text-sm font-medium text-white hover:bg-sky-600 disabled:opacity-50"
      >
        {t('shipments.confirm')}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 dark:border-gray-600 dark:text-gray-300"
      >
        {t('shipments.cancel')}
      </button>
    </div>
  )
}
