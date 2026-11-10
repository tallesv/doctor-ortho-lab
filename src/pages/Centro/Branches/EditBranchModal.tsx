import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import Modal from '@/components/Modal'
import Input from '@/components/Form/Input'
import Button from '@/components/Button'
import { branchHooks } from '@/shared/api/Branches'
import type { Branch } from '@/@types'

const branchSchema = z.object({
  name: z.string().min(1, 'nameRequired'),
})

type BranchFormValues = z.infer<typeof branchSchema>

interface EditBranchModalProps {
  branch: Branch | null
  onClose: () => void
}

export default function EditBranchModal({ branch, onClose }: EditBranchModalProps) {
  const { t } = useTranslation('branches')
  const tError = (message?: string) => (message ? t(message as never) : undefined)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<BranchFormValues>({ resolver: zodResolver(branchSchema) })
  const { mutate, isPending } = branchHooks.useUpdate()

  useEffect(() => {
    if (branch) reset({ name: branch.name })
  }, [branch, reset])

  function onSubmit(values: BranchFormValues) {
    if (!branch) return
    mutate({ id: branch.id, input: { name: values.name } }, { onSuccess: onClose })
  }

  return (
    <Modal open={Boolean(branch)} onClose={onClose} title={t('editTitle')}>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <Input label={t('nameLabel')} {...register('name')} error={tError(errors.name?.message)} />
        <Button type="submit" isLoading={isPending} className="mt-2">
          {isPending ? t('saving') : t('save')}
        </Button>
      </form>
    </Modal>
  )
}
