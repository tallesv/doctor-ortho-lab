import { createResourceHooks } from '@/shared/api/createResourceHooks'
import type { Branch, CreateBranchInput } from '@/@types'

const baseBranchHooks = createResourceHooks<Branch, CreateBranchInput>('branches', {
  entityLabel: 'Filial',
  paramKey: 'branch',
  collectionPath: '/users/{firebaseId}/branches',
})

// TEMPORARY: matches the two stub fields documented on the Branch type
// itself (src/@types/Branch.ts) — the real API returns neither. Exported so
// tests can assert against this value instead of a magic number.
export const STUB_CREDIT_BALANCE = 100

function withStubFields(branch: Branch): Branch {
  return { ...branch, documentationCenterName: '', creditBalance: STUB_CREDIT_BALANCE }
}

export const branchHooks = {
  ...baseBranchHooks,
  useList(...args: Parameters<typeof baseBranchHooks.useList>) {
    const query = baseBranchHooks.useList(...args)
    return { ...query, data: query.data?.map(withStubFields) }
  },
}
