import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, ApiError } from '@/client/api'
import { keysToCamelCase, keysToSnakeCase } from '@/shared/api/caseTransform'
import { createResourceHooks } from '@/shared/api/createResourceHooks'
import type { RealServiceOrder, CreateBranchServiceOrderInput } from '@/@types'

// Two hook sets share the same flat resource — useGet always resolves
// `/service_orders/{id}` regardless of which one is used — but differ in
// their list path. The real backend exposes two different collection
// routes for the same resource: one branch-scoped (Centro's list) and one
// user-scoped (Orto's list, and also usable for a Centro-wide view). Only
// useList and useGet are exercised by this plan; useCreate/useUpdate/
// useDelete exist because createResourceHooks always returns them, but
// creation lands in a later sub-project.
export const realServiceOrdersByBranchHooks = createResourceHooks<RealServiceOrder>(
  'service_orders',
  {
    entityLabel: 'Ordem de Serviço',
    paramKey: 'service_order',
    collectionPath: '/branches/{branchId}/service_orders',
  },
)

export const realServiceOrdersByUserHooks = createResourceHooks<RealServiceOrder>(
  'service_orders',
  {
    entityLabel: 'Ordem de Serviço',
    paramKey: 'service_order',
    collectionPath: '/users/{firebaseId}/service_orders',
  },
)

// Admin-only: the real backend also exposes a flat, unscoped list — every
// service order across every branch and center. Unlike the two sets above,
// no `collectionPath` override is passed, so `useList()` falls back to
// createResourceHooks' default flat path (`/service_orders`), matching the
// already-flat path every hook set's `useGet` resolves to. Centro/Orto never
// use this hook set — the Admin queue page is its only consumer.
export const realServiceOrdersHooks = createResourceHooks<RealServiceOrder>('service_orders', {
  entityLabel: 'Ordem de Serviço',
  paramKey: 'service_order',
})

// Centro's creation flow identifies the orthodontist by their real
// firebaseId at the root of the body, alongside the wrapped `service_order`
// object — a shape createResourceHooks' generic useCreate can't express (it
// only wraps the whole body under one key). Bespoke useMutation instead,
// same pattern as useFileUpload/useSendReportMutation elsewhere in this
// codebase. Named for the branch-scoped endpoint it posts to, since a
// differently-scoped creation hook (e.g. for the Orthodontist's own
// self-creation flow, sub-project 4b) may exist alongside this one later.
export function useCreateBranchServiceOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      branchId,
      orthodontistFirebaseId,
      ...rest
    }: CreateBranchServiceOrderInput) => {
      const body = {
        orthodontist_firebase_id: orthodontistFirebaseId,
        service_order: keysToSnakeCase(rest),
      }
      const data = await api<unknown>(`/branches/${branchId}/service_orders`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      return keysToCamelCase<RealServiceOrder>(data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: realServiceOrdersByBranchHooks.keys.all })
      toast.success('Cadastro de ordem de serviço realizado com sucesso.')
    },
    onError: (error) => {
      // The orthodontist-not-found case gets its own inline message under
      // the orthodontist search-select (see the Nova page) instead of this
      // generic toast — it's the single most likely real-world failure of
      // this flow, and a stale selection deserves a more actionable message
      // than "something went wrong."
      const isOrthodontistNotFound = error instanceof ApiError && [404, 422].includes(error.status)
      if (!isOrthodontistNotFound) {
        toast.error('Não foi possível cadastrar ordem de serviço.')
      }
    },
  })
}
