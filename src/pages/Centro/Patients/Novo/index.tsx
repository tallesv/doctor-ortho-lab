import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useCenterClinicQuery, useCreateCenterPatientMutation } from '@/shared/api/CenterPatients'
import CenterPatientForm from '../CenterPatientForm'
import NoClinicNotice from '../NoClinicNotice'
import { emptyCenterPatientFormValues, type toPatientInput } from '../patientFormValues'

function NewPatientContent({ clinicId }: { clinicId: string }) {
  const { t } = useTranslation('patients')
  const navigate = useNavigate()
  const create = useCreateCenterPatientMutation(clinicId)

  async function handleSubmit(input: ReturnType<typeof toPatientInput>) {
    const created = await create.mutateAsync(input)
    navigate(`/centro/pacientes/${created.id}`)
  }

  return (
    <CenterPatientForm
      clinicId={clinicId}
      defaultValues={emptyCenterPatientFormValues}
      submitLabel={t('new.submit')}
      onSubmit={handleSubmit}
    />
  )
}

export default function NewCenterPatientPage() {
  const { t } = useTranslation('patients')
  const { data: clinic } = useCenterClinicQuery()

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{t('new.title')}</h1>
      {clinic === null && <NoClinicNotice />}
      {clinic && <NewPatientContent clinicId={clinic.id} />}
    </div>
  )
}
