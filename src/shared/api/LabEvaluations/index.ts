import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/client/api'
import i18n from '@/config/i18n'
import { useAuth } from '@/hooks/auth'
import { keysToCamelCase } from '@/shared/api/caseTransform'
import { withActor } from '@/shared/api/CenterPatients'
import { documentErrorMessage } from '@/shared/api/PatientDocuments'
import type { LabEvaluation, LabEvaluationDentition, LabEvaluationOpinion } from '@/@types'

export const labEvaluationKeys = {
  patient: (patientId: string | undefined) => ['labEvaluations', 'patient', patientId] as const,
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
