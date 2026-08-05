import { http, HttpResponse } from 'msw'
import type { CreateServiceOrderInput, ServiceOrder } from '@/@types'
import { serviceOrdersFixture } from '../data/serviceOrders'
import { branchesFixture } from '../data/branches'

export const serviceOrdersHandlers = [
  http.get('*/service-orders', ({ request }) => {
    const url = new URL(request.url)
    const branchId = url.searchParams.get('branchId')
    const results = branchId
      ? serviceOrdersFixture.filter((os) => os.branchId === branchId)
      : serviceOrdersFixture
    return HttpResponse.json(results)
  }),

  http.get('*/service-orders/:id', ({ params }) => {
    const found = serviceOrdersFixture.find((os) => os.id === params.id)
    if (!found) return new HttpResponse(null, { status: 404 })
    return HttpResponse.json(found)
  }),

  http.post('*/service-orders', async ({ request }) => {
    const input = (await request.json()) as CreateServiceOrderInput
    const created: ServiceOrder = {
      id: `os-${crypto.randomUUID()}`,
      status: 'aguardando_analise',
      adminChanged: false,
      createdAt: new Date().toISOString(),
      ...input,
    }
    serviceOrdersFixture.push(created)

    const branch = branchesFixture.find((b) => b.id === input.branchId)
    if (branch) branch.creditBalance -= 1

    return HttpResponse.json(created, { status: 201 })
  }),

  http.patch('*/service-orders/:id', async ({ params, request }) => {
    const found = serviceOrdersFixture.find((os) => os.id === params.id)
    if (!found) return new HttpResponse(null, { status: 404 })
    const updates = (await request.json()) as Partial<ServiceOrder>
    Object.assign(found, updates)
    return HttpResponse.json(found)
  }),
]
