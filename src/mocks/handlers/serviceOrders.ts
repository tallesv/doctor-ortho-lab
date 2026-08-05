/**
 * SECURITY: these mocks serve any Service Order to any caller — the real Rails
 * endpoints must NOT. `GET /service-orders/:id` and `GET /service-orders` have
 * to be scoped to the authenticated principal server-side: a Documentation
 * Center sees only orders belonging to its own branches, an Orthodontist only
 * their own (matched on `orthodontistEmail`), and Admin sees everything. An
 * unscoped fetch-by-id leaks LGPD-sensitive case data across tenants.
 */
import { http, HttpResponse } from 'msw'
import type { CreateServiceOrderInput, ServiceOrder } from '@/@types'
import { serviceOrdersFixture } from '../data/serviceOrders'
import { branchesFixture } from '../data/branches'

export const serviceOrdersHandlers = [
  http.get('*/service-orders', ({ request }) => {
    const url = new URL(request.url)
    const branchId = url.searchParams.get('branchId')
    const orthodontistEmail = url.searchParams.get('orthodontistEmail')
    let results = serviceOrdersFixture
    if (branchId) results = results.filter((os) => os.branchId === branchId)
    if (orthodontistEmail) {
      results = results.filter((os) => os.orthodontistEmail === orthodontistEmail)
    }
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
