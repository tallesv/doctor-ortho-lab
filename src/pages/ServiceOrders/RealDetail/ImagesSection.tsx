import { useState } from 'react'
import { useFileDelete, useFileUpload } from '@/hooks/useFileUpload'
import type { RealServiceOrder } from '@/@types'
import { IMAGE_FIELDS, type ImageField } from './imageFields'
import EditableFileSlot from './EditableFileSlot'

interface ImagesSectionProps {
  os: RealServiceOrder
}

export default function ImagesSection({ os }: ImagesSectionProps) {
  const uploadFile = useFileUpload()
  const deleteFile = useFileDelete()
  const [urls, setUrls] = useState<Record<ImageField, string | null>>({
    image1: null,
    image2: null,
    image3: null,
  })

  async function handleSend(field: ImageField, file: File) {
    const oldUrl = urls[field]
    const path = `service-orders/${os.branchId}/${os.id}/images/${crypto.randomUUID()}-${file.name}`
    const newUrl = await uploadFile.mutateAsync({ file, path })

    setUrls((prev) => ({ ...prev, [field]: newUrl }))

    if (oldUrl) {
      deleteFile.mutate(oldUrl)
    }
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Imagens</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        As imagens enviadas ainda não são salvas permanentemente.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {IMAGE_FIELDS.map(({ field, label }) => (
          <EditableFileSlot
            key={field}
            label={label}
            url={urls[field]}
            onSend={(file) => handleSend(field, file)}
            accept="image/*"
          />
        ))}
      </div>
    </div>
  )
}
