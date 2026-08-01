import { http, HttpResponse } from 'msw'
import type { Branch, CreateBranchInput } from '@/@types'
import { branchesFixture } from '../data/branches'

export const branchesHandlers = [
  http.get('*/branches', () => HttpResponse.json(branchesFixture)),
  http.post('*/branches', async ({ request }) => {
    const input = (await request.json()) as CreateBranchInput
    const created: Branch = {
      id: `branch-${branchesFixture.length + 1}`,
      documentationCenterId: 'center-1',
      creditBalance: 0,
      createdAt: new Date().toISOString(),
      ...input,
    }
    branchesFixture.push(created)
    return HttpResponse.json(created, { status: 201 })
  }),
]
