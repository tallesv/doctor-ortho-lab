import { createResourceHooks } from '@/shared/api/createResourceHooks'
import type { RealServiceOrder } from '@/@types'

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
