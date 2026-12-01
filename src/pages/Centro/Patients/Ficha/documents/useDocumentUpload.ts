import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError } from '@/client/api'
import i18n from '@/config/i18n'
import { useFileDelete, useFileUpload } from '@/hooks/useFileUpload'
import { documentErrorMessage, patientDocumentKeys, useCreatePatientDocumentsMutation } from '@/shared/api/PatientDocuments'
import type { DocumentCategory, DocumentSlot } from '@/@types'

interface UploadItem {
  category: DocumentCategory
  slot: DocumentSlot
  takenOn: string
}

/**
 * Sobe os arquivos para o Storage e cria todos num único POST. Em falha apaga
 * do Storage o que já subiu (exceto se o servidor pode ter salvado: erro sem resposta).
 * Resolve `true` só se tudo foi salvo.
 */
export function useDocumentUpload(patientId: string) {
  const { mutateAsync: uploadFile } = useFileUpload()
  const { mutateAsync: deleteFile } = useFileDelete()
  const { mutateAsync: createDocuments } = useCreatePatientDocumentsMutation(patientId)
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)

  const upload = async (files: File[], item: UploadItem): Promise<boolean> => {
    if (files.length === 0) return false
    setBusy(true)
    const results = await Promise.allSettled(
      files.map((file) =>
        uploadFile({
          file,
          path: `patients/${patientId}/documents/${item.category}/${crypto.randomUUID()}-${file.name}`,
        }),
      ),
    )
    const urls = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
    const storageFailure = results.some((r) => r.status === 'rejected')
    try {
      if (storageFailure) throw new Error('storage upload failed')
      await createDocuments(urls.map((url) => ({ ...item, url })))
      toast.success(i18n.t('patients:documents.toast.uploaded', { count: urls.length }))
      return true
    } catch (error) {
      // Sem resposta, o servidor pode ter salvado: manter os arquivos.
      if (storageFailure || error instanceof ApiError) {
        await Promise.allSettled(urls.map((url) => deleteFile(url)))
      } else {
        // Os arquivos ficaram: a lista precisa refletir o que o servidor possa ter salvo.
        queryClient.invalidateQueries({ queryKey: patientDocumentKeys.all(patientId) })
      }
      toast.error(documentErrorMessage(error, i18n.t('patients:documents.toast.uploadFailed')))
      return false
    } finally {
      setBusy(false)
    }
  }

  return { upload, busy }
}
