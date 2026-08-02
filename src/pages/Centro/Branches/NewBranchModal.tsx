import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Modal from '@/components/Modal'
import Input from '@/components/Form/Input'
import { branchHooks } from '@/shared/api/Branches'

const branchSchema = z.object({
  name: z.string().min(1, 'Informe o nome da filial.'),
  city: z.string().min(1, 'Informe a cidade.'),
  state: z.string().min(1, 'Informe o estado.'),
})

type BranchFormValues = z.infer<typeof branchSchema>

interface NewBranchModalProps {
  open: boolean
  onClose: () => void
}

export default function NewBranchModal({ open, onClose }: NewBranchModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BranchFormValues>({ resolver: zodResolver(branchSchema) })
  const { mutate, isPending } = branchHooks.useCreate()

  function handleClose() {
    reset()
    onClose()
  }

  function onSubmit(values: BranchFormValues) {
    mutate(values, { onSuccess: handleClose })
  }

  return (
    <Modal open={open} onClose={handleClose} title="Nova Filial">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Input label="Nome da filial" {...register('name')} error={errors.name?.message} />
        <Input label="Cidade" {...register('city')} error={errors.city?.message} />
        <Input label="Estado" {...register('state')} error={errors.state?.message} />
        <button
          type="submit"
          disabled={isPending}
          className="mt-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50"
        >
          {isPending ? 'Salvando...' : 'Salvar'}
        </button>
      </form>
    </Modal>
  )
}
