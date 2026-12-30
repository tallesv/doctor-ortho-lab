import { useEffect, useRef, useState } from 'react'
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
import { useUserClinicsQuery } from '@/shared/api/Users/useUserClinicsQuery'
import { isValidCpf } from '@/utils/isValidCpf'
import type { CenterPatient } from '@/@types'
import NativeSelect from './NativeSelect'
import ParentFields from './ParentFields'
import PhonesField from './PhonesField'
import {
  centerPatientSchema,
  fromLookup,
  lockedFromLookup,
  mergeLookup,
  restoreBeforeLookup,
  toPatientInput,
  type CenterPatientFormValues,
} from './patientFormValues'
import { LOCKED_FIELD, type FieldLock } from './fieldLock'

interface CenterPatientFormProps {
  /** Clínica do formulário: o lookup por CPF só aponta ficha existente nela. */
  clinicId?: string
  defaultValues: CenterPatientFormValues
  original?: CenterPatient
  submitLabel: string
  onSubmit: (input: ReturnType<typeof toPatientInput>) => Promise<unknown> | void
}

type CpfLookupState = {
  cpf: string
  existingPatientId: number | null
  locked: ReturnType<typeof lockedFromLookup>
  /** o formulário antes da consulta, para desfazê-la se o CPF mudar */
  before: CenterPatientFormValues
  /** quantos telefones havia logo depois de juntar os da pessoa */
  mergedPhones: number
} | null

const digits = (v: string) => v.replace(/\D/g, '')

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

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
  clinicId,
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
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = methods

  const [lookup, setLookup] = useState<CpfLookupState>(null)
  const lastLookedUp = useRef<string | null>(null)
  // a API só devolve a pessoa com CPF e data de nascimento: os dois contam
  const lastLookedUpBirthdate = useRef<string | null>(null)
  const birthdate = useWatch({ control, name: 'birthdate' })
  const age = ageFrom(birthdate)
  const dentistId = useWatch({ control, name: 'requestingDentistId' })
  const { data: dentistClinics = [] } = useUserClinicsQuery(dentistId || undefined)
  const chooseClinic = dentistClinics.length > 1
  // Na edição, o campo em branco mantém a clínica atual só enquanto o dentista é
  // o original; com outro dentista, a API escolhe a clínica dele ("Automática").
  const blankClinicLabel =
    original && String(original.requestingDentist?.id ?? '') !== String(dentistId ?? '')
      ? 'form.automaticClinic'
      : 'form.keepCurrentClinic'

  // Novo cadastro: a clínica pessoal (a primeira) vem escolhida. Na edição a API
  // não devolve a escolha anterior, então fica em branco ("manter a atual").
  useEffect(() => {
    if (original || !chooseClinic || !dentistClinics[0]) return
    if (!dentistClinics.some((c) => c.id === getValues('requestingDentistClinicId'))) {
      setValue('requestingDentistClinicId', dentistClinics[0].id)
    }
  }, [original, chooseClinic, dentistClinics, getValues, setValue])

  // Ao sair do CPF ou da data de nascimento: só consulta com os dois completos.
  async function handleLookup() {
    if (original) return
    const cpf = getValues('cpf').trim()
    const birthdate = getValues('birthdate')
    if (!isValidCpf(cpf)) {
      lastLookedUp.current = null
      setLookup(null)
      return
    }
    if (!ISO_DATE.test(birthdate ?? '')) return
    // compare digits: re-formatting the same CPF must not look it up again over the lookup's own values
    const sameLookup =
      digits(cpf) === digits(lastLookedUp.current ?? '') && birthdate === lastLookedUpBirthdate.current
    if (sameLookup || !user?.uid) return
    lastLookedUp.current = cpf
    lastLookedUpBirthdate.current = birthdate
    setLookup(null)
    try {
      const person = await lookupPersonByCpf(cpf, birthdate, user.uid, clinicId)
      if (lastLookedUp.current !== cpf) return
      if (!person) return
      // não apaga o que foi digitado onde a pessoa está em branco (nem o "Indicado por")
      const fromPerson = fromLookup(person)
      const before = getValues()
      const merged = mergeLookup(before, fromPerson)
      reset(merged)
      setLookup({
        cpf,
        existingPatientId: person.patientIdsInMyClinics?.[0] ?? null,
        locked: lockedFromLookup(fromPerson),
        before,
        mergedPhones: merged.phones.length,
      })
    } catch {
      // A failed lookup must not block the registration; the backend validates anyway.
      lastLookedUp.current = null
      lastLookedUpBirthdate.current = null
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
  const birthdateField = register('birthdate')
  const required = (label: string) => `${label} *`
  const blocked = lookup?.existingPatientId != null
  // O que a pessoa encontrada já tem fica só-leitura: o backend só preenche
  // campos vazios, então uma correção aqui seria descartada em silêncio.
  const isLocked: FieldLock = (path) => lookup?.locked.fields.has(path) ?? false
  const lock = (path: string) => (isLocked(path) ? { readOnly: true, className: LOCKED_FIELD } : {})

  // Outro CPF (ou CPF apagado): volta a ser um cadastro novo, tudo editável,
  // sem nada da pessoa encontrada pelo CPF anterior.
  function handleCpfChange(value: string) {
    // uma consulta ainda em andamento para o CPF anterior passa a ser ignorada
    if (lastLookedUp.current !== null && digits(value) !== digits(lastLookedUp.current)) {
      lastLookedUp.current = null
    }
    if (lookup && digits(value) !== digits(lookup.cpf)) {
      reset({
        ...restoreBeforeLookup(getValues(), lookup.before, lookup.locked, lookup.mergedPhones),
        cpf: value,
      })
      setLookup(null)
    }
  }

  return (
    <FormProvider {...methods}>
      <form onSubmit={submit} noValidate className="grid gap-6">
        {lookup && (
          <div role="status" className="rounded-lg border border-sky-300 bg-sky-50 p-3 text-sm text-sky-900 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-100">
            <p>{t('form.banner.found')}</p>
            <p className="mt-1">{t('form.banner.locked')}</p>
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
                onChange={(o) => {
                  if (String(o.id) !== field.value) setValue('requestingDentistClinicId', '')
                  field.onChange(String(o.id))
                }}
                placeholder={t('form.select')}
                isLoading={isLoadingOrthodontists}
                error={tError(errors.requestingDentistId?.message)}
              />
            )}
          />
          {chooseClinic && (
            <NativeSelect
              label={t('form.requestingDentistClinic')}
              options={[
                ...(original ? [{ value: '', label: t(blankClinicLabel) }] : []),
                ...dentistClinics.map((c) => ({ value: c.id, label: c.name })),
              ]}
              {...register('requestingDentistClinicId')}
            />
          )}
          <Input
            label={required(t('form.registrationNumber'))}
            error={tError(errors.registrationNumber?.message)}
            {...register('registrationNumber')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={required(t('form.name'))}
            error={tError(errors.name?.message)}
            {...register('name')}
            {...lock('name')}
          />
          <Input label={t('form.socialName')} {...register('socialName')} {...lock('socialName')} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <Input
                type="date"
                label={required(t('form.birthdate'))}
                error={tError(errors.birthdate?.message)}
                {...birthdateField}
                onBlur={(event) => {
                  void birthdateField.onBlur(event)
                  void handleLookup()
                }}
                {...lock('birthdate')}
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
            onChange={(event) => {
              void cpfField.onChange(event)
              handleCpfChange(event.target.value)
            }}
            onBlur={(event) => {
              void cpfField.onBlur(event)
              void handleLookup()
            }}
          />
          <Input label={t('form.rg')} {...register('rg')} {...lock('rg')} />
          <NativeSelect
            label={required(t('form.gender'))}
            error={tError(errors.gender?.message)}
            options={[
              { value: '', label: t('form.select') },
              { value: 'Masculino', label: t('form.genderMale') },
              { value: 'Feminino', label: t('form.genderFemale') },
            ]}
            {...register('gender')}
            disabled={isLocked('gender')}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={t('form.indicatedBy')} {...register('indicatedBy')} />
          <Input label={t('form.profession')} {...register('profession')} {...lock('profession')} />
          <Input label={t('form.maritalStatus')} {...register('maritalStatus')} {...lock('maritalStatus')} />
          <Input label={t('form.education')} {...register('education')} {...lock('education')} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input
              label={required(t('form.address'))}
              error={tError(errors.address?.message)}
              {...register('address')}
              {...lock('address')}
            />
          </div>
          <Input
            type="email"
            label={required(t('form.email'))}
            error={tError(errors.email?.message)}
            {...register('email')}
            {...lock('email')}
          />
          <PhonesField lockedCount={lookup?.locked.phones ?? 0} />
        </div>

        <ParentFields parent="father" isLocked={isLocked} />
        <ParentFields parent="mother" isLocked={isLocked} />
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
