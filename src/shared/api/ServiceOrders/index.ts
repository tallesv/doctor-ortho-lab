import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { createResourceHooks } from '@/shared/api/createResourceHooks'
import { api } from '@/client/api'
import type { ServiceOrder, CreateServiceOrderInput } from '@/@types'

export const serviceOrderHooks = createResourceHooks<ServiceOrder, CreateServiceOrderInput>(
  'service-orders',
  { entityLabel: 'Ordem de Serviço' },
)

// Silent variant of serviceOrderHooks.useUpdate(): clears the "not viewed"
// flag when a Centro/Orto user opens an OS detail page. No toast — this
// happens automatically on page load, not as a result of a user action.
export function useMarkServiceOrderViewed() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      api<ServiceOrder>(`/service-orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ adminChanged: false }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serviceOrderHooks.keys.all })
    },
    // No user-facing toast: the badge simply staying on is the correct fallback
    // UX for a failed background PATCH. Log it so the failure is diagnosable.
    onError: (error) => {
      console.warn('Failed to mark service order as viewed', error)
    },
  })
}

interface SendReportInput {
  id: string
  diagnosticReportUrl: string
  treatmentPlanReportUrl: string
}

// Admin-only: attaches both report files, marks the OS concluded, and flags
// it as changed so the Center sees a "Não visualizado" badge on the list.
export function useSendReportMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, diagnosticReportUrl, treatmentPlanReportUrl }: SendReportInput) =>
      api<ServiceOrder>(`/service-orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          diagnosticReportUrl,
          treatmentPlanReportUrl,
          status: 'concluida',
          adminChanged: true,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serviceOrderHooks.keys.all })
      toast.success('Relatórios enviados com sucesso.')
    },
    onError: () => {
      toast.error('Não foi possível enviar os relatórios.')
    },
  })
}
