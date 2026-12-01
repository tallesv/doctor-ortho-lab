import { useFieldArray, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'
import NativeSelect from './NativeSelect'
import { LOCKED_FIELD } from './fieldLock'
import type { CenterPatientFormValues } from './patientFormValues'

const PHONE_LABELS = ['celular', 'residencial', 'recado'] as const

/**
 * `lockedCount`: os primeiros telefones são da pessoa encontrada pelo CPF —
 * só-leitura e sem remover; dá para acrescentar outros.
 */
export default function PhonesField({ lockedCount = 0 }: { lockedCount?: number }) {
  const { t } = useTranslation('patients')
  const { register, control, formState } = useFormContext<CenterPatientFormValues>()
  const { fields, append, remove } = useFieldArray({ control, name: 'phones' })
  const tError = (message?: string) => (message ? t(message as never) : undefined)
  const { phones } = formState.errors
  const arrayError = phones?.message ?? phones?.root?.message

  return (
    <div className="sm:col-span-2">
      <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
        {t('form.phones.title')} *
      </p>
      <div className="grid gap-3">
        {fields.map((field, i) => {
          const locked = i < lockedCount
          return (
            <div key={field.id} className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label={t('form.phones.number')}
                  type="tel"
                  id={`phone-number-${i}`}
                  error={tError(phones?.[i]?.number?.message)}
                  {...register(`phones.${i}.number`)}
                  {...(locked && { readOnly: true, className: LOCKED_FIELD })}
                />
              </div>
              <NativeSelect
                label={t('form.phones.label')}
                id={`phone-label-${i}`}
                // sem rótulo fica sem rótulo ('' -> label null): não reescreve o telefone
                options={[
                  { value: '', label: '—' },
                  ...PHONE_LABELS.map((value) => ({ value, label: t(`form.phones.labels.${value}`) })),
                ]}
                {...register(`phones.${i}.label`)}
                disabled={locked}
              />
              <Button
                type="button"
                variant="secondary"
                aria-label={t('form.phones.remove', { n: i + 1 })}
                disabled={locked || fields.length === 1}
                onClick={() => remove(i)}
              >
                ×
              </Button>
            </div>
          )
        })}
      </div>
      {arrayError && <p className="mt-1 text-xs text-red-500">{tError(arrayError)}</p>}
      <Button
        type="button"
        variant="secondary"
        className="mt-3"
        onClick={() => append({ number: '', label: 'celular' })}
      >
        {t('form.phones.add')}
      </Button>
    </div>
  )
}
