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

// Reuses the name already seeded in mock data, so newly-created records stay
// visually consistent with existing (still-mocked) Service Orders pages that
// render this field, instead of showing a blank cell that looks like data
// corruption.
export const STUB_DOCUMENTATION_CENTER_NAME = 'OrtoDoc Imagem'

function withStubFields(branch: Branch): Branch {
  return {
    ...branch,
    documentationCenterName: STUB_DOCUMENTATION_CENTER_NAME,
    creditBalance: STUB_CREDIT_BALANCE,
  }
}

export const branchHooks = {
  ...baseBranchHooks,
  useList(...args: Parameters<typeof baseBranchHooks.useList>) {
    const query = baseBranchHooks.useList(...args)
    return { ...query, data: query.data?.map(withStubFields) }
  },
  useGet(...args: Parameters<typeof baseBranchHooks.useGet>) {
    const query = baseBranchHooks.useGet(...args)
    return { ...query, data: query.data ? withStubFields(query.data) : query.data }
  },
  useCreate() {
    const mutation = baseBranchHooks.useCreate()
    return { ...mutation, data: mutation.data ? withStubFields(mutation.data) : mutation.data }
  },
  useUpdate() {
    const mutation = baseBranchHooks.useUpdate()
    return { ...mutation, data: mutation.data ? withStubFields(mutation.data) : mutation.data }
  },
}
