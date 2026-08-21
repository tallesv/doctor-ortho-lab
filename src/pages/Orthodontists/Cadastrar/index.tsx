import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { ChangeEvent } from 'react'
import Input from '@/components/Form/Input'
import Button from '@/components/Button'
import { formatCpf, isValidCpf } from '@/utils/cpf'
import {
  useCreateOrthodontistAccountMutation,
  EmailAlreadyInUseError,
} from '@/shared/api/Users/useCreateOrthodontistAccountMutation'

const schema = z.object({
  name: z.string().min(1, 'Informe o nome.'),
  email: z.string().min(1, 'Informe o e-mail.').email('E-mail inválido.'),
  cpf: z.string().refine(isValidCpf, 'CPF inválido.'),
})

type FormValues = z.infer<typeof schema>

export default function CadastrarOrtodontistaPage() {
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
          setError('email', { message: error.message })
        }
      },
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
        Cadastrar Ortodontista
      </h1>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <div className="flex flex-row gap-4">
          <div className="flex-1">
            <Input label="Nome" {...register('name')} error={errors.name?.message} />
          </div>
          <div className="flex-1">
            <Input
              label="E-mail"
              type="email"
              {...register('email')}
              error={errors.email?.message}
            />
          </div>
          <div className="flex-1">
            <Input
              label="CPF"
              {...register('cpf', {
                onChange: (event: ChangeEvent<HTMLInputElement>) => {
                  event.target.value = formatCpf(event.target.value)
                },
              })}
              error={errors.cpf?.message}
            />
          </div>
        </div>

        <div className="flex gap-4">
          <Button type="button" variant="secondary" onClick={() => reset()}>
            Limpar
          </Button>
          <Button type="submit" isLoading={isPending}>
            {isPending ? 'Criando...' : 'Criar Conta'}
          </Button>
        </div>
      </form>
    </div>
  )
}
