import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, ApiError } from '@/client/api'
import i18n from '@/config/i18n'
import { useAuth } from '@/hooks/auth'
import { useFileDelete } from '@/hooks/useFileUpload'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import { withActor } from '@/shared/api/CenterPatients'
import type { DocumentCategory, DocumentInput, DocumentSlot, PatientDocument } from '@/@types'

export const patientDocumentKeys = {
  list: (patientId: string | undefined, category: DocumentCategory) =>
    ['patientDocuments', patientId, category] as const,
  all: (patientId: string | undefined) => ['patientDocuments', patientId] as const,
  dates: (patientId: string | undefined) => ['patientDocuments', patientId, 'dates'] as const,
}

/** Mensagem da API (`errors` ou `error`) ou o texto de reserva. */
export function documentErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const body = error.body as { errors?: unknown; error?: unknown } | undefined
    if (Array.isArray(body?.errors) && body.errors.length > 0) return body.errors.join(', ')
    if (typeof body?.error === 'string' && body.error) return body.error
  }
  return fallback
}

export function usePatientDocumentsQuery(patientId: string | undefined, category: DocumentCategory) {
  const actor = useAuth().user?.uid
  return useQuery({
    queryKey: patientDocumentKeys.list(patientId, category),
    enabled: Boolean(actor && patientId),
    queryFn: async () => {
      const data = await api<unknown>(withActor(`/patients/${patientId}/patient_documents`, actor, { category }))
      return keysToCamelCase<PatientDocument[]>(data)
    },
  })
}

/**
 * Datas de inclusão (`takenOn`) com algum documento, em qualquer categoria, da
 * mais recente para a mais antiga. O envio ao dentista é por data, não por
 * categoria: é isso que diz se uma data já existe. Invalidada junto com as
 * listas por categoria (mesmo prefixo).
 */
export function usePatientDocumentDatesQuery(patientId: string | undefined) {
  const actor = useAuth().user?.uid
  return useQuery({
    queryKey: patientDocumentKeys.dates(patientId),
    enabled: Boolean(actor && patientId),
    queryFn: async () => {
      const data = await api<unknown>(withActor(`/patients/${patientId}/patient_documents`, actor))
      const documents = keysToCamelCase<PatientDocument[]>(data)
      return Array.from(new Set(documents.map((d) => d.takenOn)))
        .sort()
        .reverse()
    },
  })
}

/** Silenciosa: quem chama controla a mensagem. */
export function useCreatePatientDocumentsMutation(patientId: string) {
  const actor = useAuth().user?.uid
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (documents: DocumentInput[]) => {
      const data = await api<unknown>(withActor(`/patients/${patientId}/patient_documents`, actor), {
        method: 'POST',
        body: JSON.stringify({
          patient_documents: documents.map((d) => ({
            category: d.category,
            slot: d.slot,
            url: d.url,
            taken_on: d.takenOn,
          })),
        }),
      })
      return keysToCamelCase<PatientDocument[]>(data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: patientDocumentKeys.all(patientId) })
    },
  })
}

export function useUpdatePatientDocumentMutation(patientId: string) {
  const actor = useAuth().user?.uid
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, slot, takenOn }: { id: string; slot?: DocumentSlot; takenOn?: string }) => {
      const patientDocument: Record<string, string> = {}
      if (slot !== undefined) patientDocument.slot = slot
      if (takenOn !== undefined) patientDocument.taken_on = takenOn
      const data = await api<unknown>(withActor(`/patient_documents/${id}`, actor), {
        method: 'PATCH',
        body: JSON.stringify({ patient_document: patientDocument }),
      })
      return keysToCamelCase<PatientDocument>(data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: patientDocumentKeys.all(patientId) })
      toast.success(i18n.t('patients:documents.toast.updated'))
    },
    onError: (error) => {
      toast.error(documentErrorMessage(error, i18n.t('patients:documents.toast.updateFailed')))
    },
  })
}

export function useDeletePatientDocumentMutation(patientId: string) {
  const actor = useAuth().user?.uid
  const queryClient = useQueryClient()
  const { mutateAsync: deleteFile } = useFileDelete()
  return useMutation({
    mutationFn: async (doc: PatientDocument) => {
      await api<unknown>(withActor(`/patient_documents/${doc.id}`, actor), { method: 'DELETE' })
      // Arquivo órfão no Storage é aceitável; a exclusão já valeu.
      try {
        await deleteFile(doc.url)
      } catch {
        /* ignorado */
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: patientDocumentKeys.all(patientId) })
      toast.success(i18n.t('patients:documents.toast.deleted'))
    },
    onError: (error) => {
      toast.error(documentErrorMessage(error, i18n.t('patients:documents.toast.deleteFailed')))
    },
  })
}
