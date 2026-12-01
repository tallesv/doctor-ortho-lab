import { useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import Input from '@/components/Form/Input'
import { LOCKED_FIELD, type FieldLock } from './fieldLock'
import type { CenterPatientFormValues } from './patientFormValues'

const CHECKBOX = 'h-4 w-4 accent-sky-500'
const CHECKBOX_LABEL = 'flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300'

const PARENT_KEYS = ['name', 'profession', 'phone', 'email', 'cpf'] as const

export default function ParentFields({
  parent,
  isLocked = () => false,
}: {
  parent: 'father' | 'mother'
  /** campos travados pelo lookup por CPF (dados que a pessoa já tem) */
  isLocked?: FieldLock
}) {
  const { t } = useTranslation('patients')
  const { register, watch, setValue, formState } = useFormContext<CenterPatientFormValues>()
  const tError = (message?: string) => (message ? t(message as never) : undefined)
  const notInformed = watch(`${parent}.notInformed`)
  const isResponsible = watch('responsible') === parent
  const errors = formState.errors[parent]
  // com algum dado já cadastrado, "Não informado" apagaria o que está travado
  const anyLocked = PARENT_KEYS.some((key) => isLocked(`${parent}.${key}`))

  function handleNotInformed(checked: boolean) {
    if (!checked) return
    for (const key of PARENT_KEYS) {
      setValue(`${parent}.${key}`, '')
    }
    if (isResponsible) setValue('responsible', '')
  }

  const field = (key: (typeof PARENT_KEYS)[number]) => ({
    id: `${parent}-${key}`,
    label: t(`form.parent.${parent}.${key}`),
    disabled: notInformed,
    error: tError(errors?.[key]?.message),
    ...register(`${parent}.${key}`),
    ...(isLocked(`${parent}.${key}`) && { readOnly: true, className: LOCKED_FIELD }),
  })

  return (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="mb-2 font-semibold text-gray-900 dark:text-gray-100">
        {t(`form.parent.${parent}.title`)}
      </legend>
      <div className="flex flex-wrap gap-6 sm:col-span-2">
        <label className={CHECKBOX_LABEL}>
          <input
            type="checkbox"
            className={CHECKBOX}
            {...register(`${parent}.notInformed`, {
              onChange: (event) => handleNotInformed(event.target.checked),
            })}
            disabled={anyLocked}
          />
          {t('form.parent.notInformed')}
        </label>
        <label className={CHECKBOX_LABEL}>
          <input
            type="checkbox"
            data-responsible
            className={CHECKBOX}
            disabled={notInformed || isLocked('responsible')}
            checked={isResponsible}
            onChange={(event) =>
              setValue('responsible', event.target.checked ? parent : '', { shouldValidate: formState.isSubmitted })
            }
          />
          {t('form.parent.responsible')}
        </label>
      </div>
      <Input {...field('name')} />
      <Input {...field('profession')} />
      <Input {...field('phone')} type="tel" />
      <Input {...field('email')} type="email" />
      <Input {...field('cpf')} />
    </fieldset>
  )
}
