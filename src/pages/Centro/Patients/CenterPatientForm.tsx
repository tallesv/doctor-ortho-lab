import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Controller, FormProvider, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'
import SearchSelect from '@/components/Form/SearchSelect'
import { useAuth } from '@/hooks/auth'
import { lookupPersonByCpf } from '@/shared/api/CenterPatients'
import { useOrthodontistsQuery } from '@/shared/api/Users/useOrthodontistsQuery'
import { isValidCpf } from '@/utils/isValidCpf'
import type { CenterPatient } from '@/@types'
import NativeSelect from './NativeSelect'
import ParentFields from './ParentFields'
import PhonesField from './PhonesField'
import {
  centerPatientSchema,
  fromLookup,
  toPatientInput,
  type CenterPatientFormValues,
} from './patientFormValues'

interface CenterPatientFormProps {
  defaultValues: CenterPatientFormValues
  original?: CenterPatient
  submitLabel: string
  onSubmit: (input: ReturnType<typeof toPatientInput>) => Promise<unknown> | void
}

type CpfLookupState = { cpf: string; existingPatientId: number | null } | null

function ageFrom(birthdate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthdate)
  if (!match) return null
  const [, y, m, d] = match.map(Number)
  const now = new Date()
  let age = now.getFullYear() - y
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1
  return age >= 0 ? age : null
}

export default function CenterPatientForm({
  defaultValues,
  original,
  submitLabel,
  onSubmit,
}: CenterPatientFormProps) {
  const { t } = useTranslation('patients')
  const { user } = useAuth()
  const tError = (message?: string) => (message ? t(message as never) : undefined)
  const { data: orthodontists = [], isLoading: isLoadingOrthodontists } = useOrthodontistsQuery()

  const methods = useForm<CenterPatientFormValues>({
    resolver: zodResolver(centerPatientSchema),
    defaultValues,
  })
  const {
    register,
    control,
    handleSubmit,
    getValues,
    reset,
    formState: { errors, isSubmitting },
  } = methods

  const [lookup, setLookup] = useState<CpfLookupState>(null)
  const lastLookedUp = useRef<string | null>(null)
  const birthdate = useWatch({ control, name: 'birthdate' })
  const age = ageFrom(birthdate)

  async function handleCpfBlur() {
    if (original) return
    const cpf = getValues('cpf').trim()
    if (!isValidCpf(cpf)) {
      lastLookedUp.current = null
      setLookup(null)
      return
    }
    if (cpf === lastLookedUp.current || !user?.uid) return
    lastLookedUp.current = cpf
    setLookup(null)
    try {
      const person = await lookupPersonByCpf(cpf, user.uid)
      if (lastLookedUp.current !== cpf) return
      if (!person) return
      reset({ ...getValues(), ...fromLookup(person), cpf })
      setLookup({ cpf, existingPatientId: person.patientIdsInMyClinics[0] ?? null })
    } catch {
      // A failed lookup must not block the registration; the backend validates anyway.
      lastLookedUp.current = null
    }
  }

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(toPatientInput(values, original))
    } catch {
      // The mutation already toasted the error; keep what the user typed.
    }
  })

  const cpfField = register('cpf')
  const required = (label: string) => `${label} *`
  const blocked = lookup?.existingPatientId != null

  return (
    <FormProvider {...methods}>
      <form onSubmit={submit} noValidate className="grid gap-6">
        {lookup && (
          <div role="status" className="rounded-lg border border-sky-300 bg-sky-50 p-3 text-sm text-sky-900 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-100">
            <p>{t('form.banner.found')}</p>
            {blocked && (
              <p className="mt-1">
                {t('form.banner.alreadyInClinic')}{' '}
                <Link to={`/centro/pacientes/${lookup.existingPatientId}`} className="font-semibold underline">
                  {t('form.banner.open')}
                </Link>
              </p>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={control}
            name="requestingDentistId"
            render={({ field }) => (
              <SearchSelect
                label={required(t('form.requestingDentist'))}
                options={orthodontists}
                getOptionKey={(o) => o.id}
                getOptionLabel={(o) => o.name}
                getOptionSearchText={(o) => `${o.name} ${o.email}`}
                value={orthodontists.find((o) => String(o.id) === field.value) ?? null}
                onChange={(o) => field.onChange(String(o.id))}
                placeholder={t('form.select')}
                isLoading={isLoadingOrthodontists}
                error={tError(errors.requestingDentistId?.message)}
              />
            )}
          />
          <Input
            label={required(t('form.registrationNumber'))}
            error={tError(errors.registrationNumber?.message)}
            {...register('registrationNumber')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={required(t('form.name'))} error={tError(errors.name?.message)} {...register('name')} />
          <Input label={t('form.socialName')} {...register('socialName')} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <Input
                type="date"
                label={required(t('form.birthdate'))}
                error={tError(errors.birthdate?.message)}
                {...register('birthdate')}
              />
            </div>
            {age !== null && (
              <span className="pb-2 text-sm text-gray-500 dark:text-gray-400">{t('form.age', { age })}</span>
            )}
          </div>
          <Input
            label={required(t('form.cpf'))}
            error={tError(errors.cpf?.message)}
            {...cpfField}
            onBlur={(event) => {
              void cpfField.onBlur(event)
              void handleCpfBlur()
            }}
          />
          <Input label={t('form.rg')} {...register('rg')} />
          <NativeSelect
            label={required(t('form.gender'))}
            error={tError(errors.gender?.message)}
            options={[
              { value: '', label: t('form.select') },
              { value: 'Masculino', label: t('form.genderMale') },
              { value: 'Feminino', label: t('form.genderFemale') },
            ]}
            {...register('gender')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={t('form.indicatedBy')} {...register('indicatedBy')} />
          <Input label={t('form.profession')} {...register('profession')} />
          <Input label={t('form.maritalStatus')} {...register('maritalStatus')} />
          <Input label={t('form.education')} {...register('education')} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input
              label={required(t('form.address'))}
              error={tError(errors.address?.message)}
              {...register('address')}
            />
          </div>
          <Input
            type="email"
            label={required(t('form.email'))}
            error={tError(errors.email?.message)}
            {...register('email')}
          />
          <PhonesField />
        </div>

        <ParentFields parent="father" />
        <ParentFields parent="mother" />
        {errors.responsible?.message && (
          <p role="alert" className="text-xs text-red-500">
            {tError(errors.responsible.message)}
          </p>
        )}

        <div>
          <Button type="submit" isLoading={isSubmitting} disabled={blocked}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </FormProvider>
  )
}
