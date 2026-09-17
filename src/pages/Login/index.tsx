import { useNavigate } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/auth'
import Button from '@/components/Button'
import Input from '@/components/Form/Input'
import { getDoctorOrthoForgotPasswordUrl, getDoctorOrthoSignUpUrl } from '@/utils/externalLinks'

const loginSchema = z.object({
  email: z.string().min(1, 'Informe o e-mail.').email('E-mail inválido.'),
  password: z.string().min(1, 'Informe a senha.'),
})

type LoginFormValues = z.infer<typeof loginSchema>

export default function LoginPage() {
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
      toast.error('E-mail ou senha inválidos.')
    }
  }

  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Entrar</h1>
      <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">Acesse sua conta Dr. Orto.</p>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-5 flex flex-col gap-4">
        <Input
          label="E-mail"
          type="email"
          placeholder="nome@clinica.com.br"
          autoComplete="email"
          {...register('email')}
          error={errors.email?.message}
        />
        <Input
          label="Senha"
          type="password"
          placeholder="••••••••"
          autoComplete="current-password"
          {...register('password')}
          error={errors.password?.message}
        />

        <div className="flex justify-end">
          <a
            href={getDoctorOrthoForgotPasswordUrl()}
            className="text-sm font-medium text-sky-600 hover:underline dark:text-sky-400"
          >
            Esqueci minha senha
          </a>
        </div>

        <Button type="submit" isLoading={isSubmitting} className="w-full">
          Entrar
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
        Centro de Documentação ainda não tem conta?{' '}
        <a
          href={getDoctorOrthoSignUpUrl()}
          className="font-medium text-sky-600 hover:underline dark:text-sky-400"
        >
          Cadastre-se
        </a>
      </p>
    </div>
  )
}
