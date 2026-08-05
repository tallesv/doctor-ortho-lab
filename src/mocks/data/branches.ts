import type { Branch } from '@/@types'

const initialBranches: Branch[] = [
  {
    id: 'branch-1',
    documentationCenterId: 'center-1',
    documentationCenterName: 'OrtoDoc Imagem',
    name: 'Unidade Matriz',
    city: 'São Paulo',
    state: 'SP',
    creditBalance: 164,
    createdAt: '2026-01-15T10:00:00.000Z',
  },
  {
    id: 'branch-2',
    documentationCenterId: 'center-1',
    documentationCenterName: 'OrtoDoc Imagem',
    name: 'Unidade Sul',
    city: 'Curitiba',
    state: 'PR',
    creditBalance: 87,
    createdAt: '2026-02-20T10:00:00.000Z',
  },
]

export const branchesFixture: Branch[] = initialBranches.map((branch) => ({ ...branch }))

// The POST handler mutates this shared array. Tests that create a branch
// must call this in afterEach to restore the seeded state for later tests
// in the same file.
export function resetBranchesFixture() {
  branchesFixture.length = 0
  branchesFixture.push(...initialBranches.map((branch) => ({ ...branch })))
}
