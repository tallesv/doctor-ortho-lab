import { createResourceHooks } from '@/shared/api/createResourceHooks'
import type { Branch, CreateBranchInput } from '@/@types'

export const branchHooks = createResourceHooks<Branch, CreateBranchInput>('branches', {
  entityKey: 'branch',
  paramKey: 'branch',
  collectionPath: '/users/{firebaseId}/branches',
})
