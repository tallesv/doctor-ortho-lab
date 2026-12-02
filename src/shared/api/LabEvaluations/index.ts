import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/client/api'
import i18n from '@/config/i18n'
import { useAuth } from '@/hooks/auth'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import { withActor } from '@/shared/api/CenterPatients'
import { documentErrorMessage } from '@/shared/api/PatientDocuments'
import type {
  DocumentSlot,
  LabEvaluation,
  LabEvaluationDentition,
  LabEvaluationDetail,
  LabEvaluationOpinion,
  LabEvaluationQueueItem,
  LabEvaluationStatus,
} from '@/@types'

export const labEvaluationKeys = {
  patient: (patientId: string | undefined) => ['labEvaluations', 'patient', patientId] as const,
  queue: () => ['labEvaluations', 'queue'] as const,
  list: (status: LabEvaluationStatus | undefined) => ['labEvaluations', 'queue', status ?? 'all'] as const,
  detail: (id: string | undefined) => ['labEvaluations', 'detail', id] as const,
}

export function usePatientLabEvaluationsQuery(patientId: string | undefined) {
  const actor = useAuth().user?.uid
  return useQuery({
    queryKey: labEvaluationKeys.patient(patientId),
    enabled: Boolean(actor && patientId),
    queryFn: async () => {
      const data = await api<unknown>(withActor(`/patients/${patientId}/lab_evaluations`, actor))
      return keysToCamelCase<LabEvaluation[]>(data)
    },
  })
}

export interface RequestLabEvaluationInput {
  takenOn: string
  dentition: LabEvaluationDentition
  opinion: LabEvaluationOpinion
}

export function useRequestLabEvaluationMutation(patientId: string) {
  const actor = useAuth().user?.uid
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ takenOn, dentition, opinion }: RequestLabEvaluationInput) => {
      const data = await api<unknown>(withActor(`/patients/${patientId}/lab_evaluations`, actor), {
        method: 'POST',
        body: JSON.stringify({ lab_evaluation: { taken_on: takenOn, dentition, opinion } }),
      })
      return keysToCamelCase<LabEvaluation & { creditAmount: number }>(data)
    },
    onSuccess: (evaluation) => {
      queryClient.invalidateQueries({ queryKey: labEvaluationKeys.patient(patientId) })
      queryClient.invalidateQueries({ queryKey: ['user-credit'] })
      toast.success(i18n.t('patients:evaluation.toast.requested', { n: Math.round(evaluation.creditAmount) }))
    },
    onError: (error) => {
      toast.error(documentErrorMessage(error, i18n.t('patients:evaluation.toast.requestFailed')))
    },
  })
}

/** Fila do LAB (admin). Sem `status`, traz todas. */
export function useLabEvaluationsQuery(status?: LabEvaluationStatus) {
  const actor = useAuth().user?.uid
  return useQuery({
    queryKey: labEvaluationKeys.list(status),
    enabled: Boolean(actor),
    queryFn: async () => {
      const data = await api<unknown>(withActor('/lab_evaluations', actor, status ? { status } : {}))
      return keysToCamelCase<LabEvaluationQueueItem[]>(data)
    },
  })
}

export function useLabEvaluationQuery(id: string | undefined) {
  const actor = useAuth().user?.uid
  return useQuery({
    queryKey: labEvaluationKeys.detail(id),
    enabled: Boolean(actor && id),
    queryFn: async () => {
      const data = await api<unknown>(withActor(`/lab_evaluations/${id}`, actor))
      return keysToCamelCase<LabEvaluationDetail>(data)
    },
  })
}

export interface UploadEvaluationReportInput {
  slot: DocumentSlot
  url: string
}

export function useUploadEvaluationReportMutation(id: string) {
  const actor = useAuth().user?.uid
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ slot, url }: UploadEvaluationReportInput) => {
      const data = await api<unknown>(withActor(`/lab_evaluations/${id}/reports`, actor), {
        method: 'POST',
        body: JSON.stringify({ report: { slot, url } }),
      })
      return keysToCamelCase<{ report: unknown; evaluation: LabEvaluationQueueItem }>(data)
    },
    onSuccess: (data) => {
      // A API já aceitou o relatório: nada aqui pode rejeitar a mutation, senão a tela apaga o arquivo que o documento usa.
      try {
        const patientId = data?.evaluation?.patient?.id
        queryClient.invalidateQueries({ queryKey: labEvaluationKeys.detail(id) })
        queryClient.invalidateQueries({ queryKey: labEvaluationKeys.queue() })
        queryClient.invalidateQueries({
          queryKey: patientId ? labEvaluationKeys.patient(patientId) : ['labEvaluations', 'patient'],
        })
        toast.success(i18n.t('admin:evaluations.detail.toast.sent'))
      } catch {
        // ignorado de propósito
      }
    },
    onError: (error) => {
      toast.error(documentErrorMessage(error, i18n.t('admin:evaluations.detail.toast.failed')))
    },
  })
}
