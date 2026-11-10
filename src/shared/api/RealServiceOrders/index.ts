import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, ApiError } from '@/client/api'
import i18n from '@/config/i18n'
import { keysToCamelCase, keysToSnakeCase } from '@/shared/api/caseTransform'
import { createResourceHooks } from '@/shared/api/createResourceHooks'
import type { RealServiceOrder, CreateBranchServiceOrderInput } from '@/@types'

// useGet always resolves `/service_orders/{id}`. Only useList and useGet
// are exercised by this plan; useCreate/useUpdate/useDelete exist because
// createResourceHooks always returns them, but creation lands in a later
// sub-project.
export const realServiceOrdersByBranchHooks = createResourceHooks<RealServiceOrder>(
  'service_orders',
  {
    entityKey: 'serviceOrder',
    paramKey: 'service_order',
    collectionPath: '/branches/{branchId}/service_orders',
  },
)

// Admin-only: the real backend also exposes a flat, unscoped list — every
// service order across every branch and center. Unlike the set above, no
// `collectionPath` override is passed, so `useList()` falls back to
// createResourceHooks' default flat path (`/service_orders`), matching the
// already-flat path every hook set's `useGet` resolves to. Centro never
// uses this hook set — the Admin queue page is its only consumer.
export const realServiceOrdersHooks = createResourceHooks<RealServiceOrder>('service_orders', {
  entityKey: 'serviceOrder',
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
      toast.success(i18n.t('resources.serviceOrder.created'))
    },
    onError: (error) => {
      // The orthodontist-not-found case gets its own inline message under
      // the orthodontist search-select (see the Nova page) instead of this
      // generic toast — it's the single most likely real-world failure of
      // this flow, and a stale selection deserves a more actionable message
      // than "something went wrong."
      const isOrthodontistNotFound = error instanceof ApiError && [404, 422].includes(error.status)
      if (!isOrthodontistNotFound) {
        toast.error(i18n.t('resources.serviceOrder.createFailed'))
      }
    },
  })
}
