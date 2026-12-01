import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/client/api'
import i18n from '@/config/i18n'
import { useAuth } from '@/hooks/auth'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import { withActor } from '@/shared/api/CenterPatients'
import { documentErrorMessage } from '@/shared/api/PatientDocuments'
import type { DocumentShipment } from '@/@types'

export const documentShipmentKeys = {
  list: (patientId: string | undefined) => ['documentShipments', patientId] as const,
}

export function useDocumentShipmentsQuery(patientId: string | undefined) {
  const actor = useAuth().user?.uid
  return useQuery({
    queryKey: documentShipmentKeys.list(patientId),
    enabled: Boolean(actor && patientId),
    queryFn: async () => {
      const data = await api<unknown>(withActor(`/patients/${patientId}/document_shipments`, actor))
      return keysToCamelCase<DocumentShipment[]>(data)
    },
  })
}

export interface DocumentShipmentInput {
  takenOn: string
  recipientId: string
  clinicId?: string
}

export function useCreateDocumentShipmentMutation(patientId: string) {
  const actor = useAuth().user?.uid
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ takenOn, recipientId, clinicId }: DocumentShipmentInput) => {
      const shipment: Record<string, string> = { taken_on: takenOn, recipient_id: recipientId }
      if (clinicId) shipment.clinic_id = clinicId
      const data = await api<unknown>(withActor(`/patients/${patientId}/document_shipments`, actor), {
        method: 'POST',
        body: JSON.stringify({ document_shipment: shipment }),
      })
      return keysToCamelCase<DocumentShipment & { copiedCount: number }>(data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentShipmentKeys.list(patientId) })
      toast.success(i18n.t('patients:shipments.toast.added'))
    },
    onError: (error) => {
      toast.error(documentErrorMessage(error, i18n.t('patients:shipments.toast.addFailed')))
    },
  })
}

export function useDeleteDocumentShipmentMutation(patientId: string) {
  const actor = useAuth().user?.uid
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (shipmentId: string) => {
      await api<unknown>(withActor(`/document_shipments/${shipmentId}`, actor), { method: 'DELETE' })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentShipmentKeys.list(patientId) })
      toast.success(i18n.t('patients:shipments.toast.removed'))
    },
    onError: (error) => {
      toast.error(documentErrorMessage(error, i18n.t('patients:shipments.toast.removeFailed')))
    },
  })
}
