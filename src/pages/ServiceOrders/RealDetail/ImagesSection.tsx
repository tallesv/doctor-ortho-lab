import { useFileDelete, useFileUpload } from '@/hooks/useFileUpload'
import { realServiceOrdersByBranchHooks } from '@/shared/api/RealServiceOrders'
import type { RealServiceOrder } from '@/@types'
import { IMAGE_FIELDS, type ImageField } from './imageFields'
import EditableFileSlot from './EditableFileSlot'

interface ImagesSectionProps {
  os: RealServiceOrder
}

export default function ImagesSection({ os }: ImagesSectionProps) {
  const uploadFile = useFileUpload()
  const deleteFile = useFileDelete()
  const updateServiceOrder = realServiceOrdersByBranchHooks.useUpdate()

  async function handleSend(field: ImageField, file: File) {
    const oldUrl = os[field]
    const path = `service-orders/${os.branchId}/${os.id}/images/${crypto.randomUUID()}-${file.name}`
    const newUrl = await uploadFile.mutateAsync({ file, path })

    const input: Partial<RealServiceOrder> = {}
    input[field] = newUrl

    await updateServiceOrder.mutateAsync({ id: os.id, input })

    if (oldUrl) {
      deleteFile.mutate(oldUrl)
    }
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Imagens</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {IMAGE_FIELDS.map(({ field, label }) => (
          <EditableFileSlot
            key={field}
            label={label}
            url={os[field]}
            onSend={(file) => handleSend(field, file)}
            accept="image/*"
          />
        ))}
      </div>
    </div>
  )
}
