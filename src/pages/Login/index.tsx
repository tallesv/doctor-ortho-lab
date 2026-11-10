import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/auth'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'
import { getDoctorOrthoForgotPasswordUrl, getDoctorOrthoSignUpUrl } from '@/utils/externalLinks'

const loginSchema = z.object({
  email: z.string().min(1, 'login.emailRequired').email('login.emailInvalid'),
  password: z.string().min(1, 'login.passwordRequired'),
})

type LoginFormValues = z.infer<typeof loginSchema>

// Zod messages are `auth` keys, translated at render so on-screen errors follow language changes.
export default function LoginPage() {
  const { t } = useTranslation('auth')
  const tError = (message?: string) => (message ? t(message as never) : undefined)
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) })

  async function onSubmit(values: LoginFormValues) {
    try {
      await signIn(values.email, values.password)
      navigate('/', { replace: true })
    } catch (error) {
      console.error('Sign-in failed', error)
      toast.error(t('login.signInFailed'))
    }
  }

  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{t('login.title')}</h1>
      <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{t('login.subtitle')}</p>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-5 flex flex-col gap-4">
        <Input
          label={t('login.email')}
          type="email"
          placeholder={t('login.emailPlaceholder')}
          autoComplete="email"
          {...register('email')}
          error={tError(errors.email?.message)}
        />
        <Input
          label={t('login.password')}
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          {...register('password')}
          error={tError(errors.password?.message)}
        />

        <div className="flex justify-end">
          <a
            href={getDoctorOrthoForgotPasswordUrl()}
            className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
          >
            {t('login.forgotPassword')}
          </a>
        </div>

        <Button type="submit" isLoading={isSubmitting} className="w-full">
          {t('login.submit')}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
        {t('login.noAccount')}{' '}
        <a
          href={getDoctorOrthoSignUpUrl()}
          className="font-medium text-sky-600 hover:underline dark:text-sky-400"
        >
          {t('login.signUp')}
        </a>
      </p>
    </div>
  )
}
