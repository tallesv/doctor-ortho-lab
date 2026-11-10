import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import Modal from '@/components/Modal'
import Input from '@/components/Form/Input'
import Button from '@/components/Button'
import { useAuth } from '@/hooks/auth'
import { branchHooks } from '@/shared/api/Branches'

const branchSchema = z.object({
  name: z.string().min(1, 'nameRequired'),
})

type BranchFormValues = z.infer<typeof branchSchema>

interface NewBranchModalProps {
  open: boolean
  onClose: () => void
}

export default function NewBranchModal({ open, onClose }: NewBranchModalProps) {
  const { user } = useAuth()
  const { t } = useTranslation('branches')
  const tError = (message?: string) => (message ? t(message as never) : undefined)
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
    mutate({ firebaseId: user?.uid ?? '', name: values.name }, { onSuccess: handleClose })
  }

  return (
    <Modal open={open} onClose={handleClose} title={t('newTitle')}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Input label={t('nameLabel')} {...register('name')} error={tError(errors.name?.message)} />
        <Button type="submit" isLoading={isPending} className="mt-2">
          {isPending ? t('saving') : t('save')}
        </Button>
      </form>
    </Modal>
  )
}
