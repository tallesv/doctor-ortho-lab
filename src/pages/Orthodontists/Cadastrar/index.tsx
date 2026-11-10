import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import Input from '@/components/Form/Input'
import Button from '@/components/Button'
import {
  useCreateOrthodontistAccountMutation,
  EmailAlreadyInUseError,
} from '@/shared/api/Users/useCreateOrthodontistAccountMutation'

const schema = z.object({
  name: z.string().min(1, 'nameRequired'),
  email: z.string().min(1, 'emailRequired').email('emailInvalid'),
})

type FormValues = z.infer<typeof schema>

export default function CadastrarOrtodontistaPage() {
  const { t } = useTranslation('orthodontists')
  const tError = (message?: string) => (message ? t(message as never) : undefined)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })
  const { mutate, isPending } = useCreateOrthodontistAccountMutation()

  function onSubmit(values: FormValues) {
    mutate(values, {
      onSuccess: () => reset(),
      onError: (error) => {
        if (error instanceof EmailAlreadyInUseError) {
          setError('email', { message: 'common:users.emailInUse' })
        }
      },
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
        {t('title')}
      </h1>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={t('name')} {...register('name')} error={tError(errors.name?.message)} />
          <Input
            label={t('email')}
            type="email"
            {...register('email')}
            error={tError(errors.email?.message)}
          />
        </div>

        <div className="flex gap-4">
          <Button type="button" variant="secondary" onClick={() => reset()}>
            {t('clear')}
          </Button>
          <Button type="submit" isLoading={isPending}>
            {isPending ? t('submitting') : t('submit')}
          </Button>
        </div>
      </form>
    </div>
  )
}
