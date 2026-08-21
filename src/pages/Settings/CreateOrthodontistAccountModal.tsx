import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Modal from '@/components/Modal'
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

interface CreateOrthodontistAccountModalProps {
  open: boolean
  onClose: () => void
}

export default function CreateOrthodontistAccountModal({
  open,
  onClose,
}: CreateOrthodontistAccountModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })
  const { mutate, isPending } = useCreateOrthodontistAccountMutation()

  function handleClose() {
    reset()
    onClose()
  }

  function onSubmit(values: FormValues) {
    mutate(values, {
      onSuccess: handleClose,
      onError: (error) => {
        if (error instanceof EmailAlreadyInUseError) {
          setError('email', { message: error.message })
        }
      },
    })
  }

  return (
    <Modal open={open} onClose={handleClose} title="Criar conta de ortodontista">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Input label="Nome" {...register('name')} error={errors.name?.message} />
        <Input
          label="E-mail"
          type="email"
          {...register('email')}
          error={errors.email?.message}
        />
        <Input
          label="CPF"
          {...register('cpf', {
            onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
              event.target.value = formatCpf(event.target.value)
            },
          })}
          error={errors.cpf?.message}
        />
        <Button type="submit" isLoading={isPending} className="mt-2">
          {isPending ? 'Criando...' : 'Criar conta'}
        </Button>
      </form>
    </Modal>
  )
}
