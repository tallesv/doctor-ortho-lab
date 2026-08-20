import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { toast } from 'sonner'
import { createResourceHooks } from './createResourceHooks'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

interface Widget {
  id: string
  name: string
}

const widgetsFixture: Widget[] = [
  { id: 'w1', name: 'Widget One' },
  { id: 'w2', name: 'Widget Two' },
]

interface Ticket {
  id: string
  title: string
  assignee: string
  status: 'open' | 'closed'
  createdAt: string
}

const server = setupServer(
  http.get('*/widgets', () => HttpResponse.json(widgetsFixture)),
  http.post('*/widgets', async ({ request }) => {
    const input = (await request.json()) as { name: string }
    return HttpResponse.json({ id: 'w3', ...input }, { status: 201 })
  }),
  http.get('*/tickets', () =>
    HttpResponse.json<Ticket[]>([
      {
        id: 'ticket-1',
        title: 'Broken login button',
        assignee: 'Dra. Beatriz Nogueira',
        status: 'open',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]),
  ),
  http.post('*/tickets', async ({ request }) => {
    const input = (await request.json()) as object
    return HttpResponse.json(
      { id: 'ticket-2', createdAt: '2026-01-02T00:00:00.000Z', ...input },
      { status: 201 },
    )
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('createResourceHooks', () => {
  const widgetHooks = createResourceHooks<Widget>('widgets', { entityLabel: 'Widget' })

  it('produces the expected query key shape', () => {
    expect(widgetHooks.keys.all).toEqual(['widgets'])
    expect(widgetHooks.keys.list()).toEqual(['widgets', 'list', undefined])
    expect(widgetHooks.keys.detail('w1')).toEqual(['widgets', 'detail', 'w1'])
  })

  it('useList fetches and returns the resource collection', async () => {
    const { result } = renderHook(() => widgetHooks.useList(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual(widgetsFixture)
  })

  it('useCreate posts the input, invalidates the list, and shows a success toast', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    function Wrapper({ children }: { children: ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    }
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')

    const { result } = renderHook(() => widgetHooks.useCreate(), { wrapper: Wrapper })

    result.current.mutate({ name: 'Widget Three' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['widgets'] })
    expect(toast.success).toHaveBeenCalledWith('Cadastro de widget realizado com sucesso.')
  })
})

describe('createResourceHooks — generalizes to a multi-field resource with an enum status', () => {
  type CreateTicketInput = Omit<Ticket, 'id' | 'createdAt'>

  const ticketHooks = createResourceHooks<Ticket, CreateTicketInput>('tickets', {
    entityLabel: 'Ticket',
  })

  it('useList resolves the resource type, including its status field', async () => {
    const { result } = renderHook(() => ticketHooks.useList(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data?.[0].status).toBe('open')
  })

  it('useCreate accepts a resource-shaped input and posts it', async () => {
    const { result } = renderHook(() => ticketHooks.useCreate(), { wrapper: createWrapper() })

    result.current.mutate({
      title: 'Broken signup form',
      assignee: 'Dr. Rafael Tomizawa',
      status: 'open',
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.title).toBe('Broken signup form')
  })
})

describe('createResourceHooks — real-backend shape (paramKey + collectionPath)', () => {
  interface Item {
    id: string
    parentId: string
    label: string
  }
  interface CreateItemInput {
    scopeId: string
    label: string
  }

  const itemHooks = createResourceHooks<Item, CreateItemInput>('items', {
    entityLabel: 'Item',
    paramKey: 'item',
    collectionPath: '/scopes/{scopeId}/items',
  })

  const realBackendServer = setupServer(
    http.get('*/scopes/:scopeId/items', ({ params }) =>
      HttpResponse.json([
        { id: 1, parent_id: Number(params.scopeId), label: 'First' },
        { id: 2, parent_id: Number(params.scopeId), label: 'Second' },
      ]),
    ),
    http.post('*/scopes/:scopeId/items', async ({ request, params }) => {
      const body = (await request.json()) as { item: { label: string } }
      return HttpResponse.json(
        { id: 9, parent_id: Number(params.scopeId), label: body.item.label },
        { status: 201 },
      )
    }),
  )

  beforeAll(() => realBackendServer.listen({ onUnhandledRequest: 'error' }))
  afterEach(() => realBackendServer.resetHandlers())
  afterAll(() => realBackendServer.close())

  it('useList substitutes {scopeId} into the collection path and camelCases + stringifies id fields in the response', async () => {
    const { result } = renderHook(() => itemHooks.useList({ scopeId: '42' }), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual([
      { id: '1', parentId: '42', label: 'First' },
      { id: '2', parentId: '42', label: 'Second' },
    ])
  })

  it('useCreate wraps the body under paramKey in snake_case, and strips path-only fields (scopeId) from it', async () => {
    let capturedBody: unknown
    realBackendServer.use(
      http.post('*/scopes/:scopeId/items', async ({ request }) => {
        capturedBody = await request.json()
        return HttpResponse.json({ id: 9, parent_id: 42, label: 'New Item' }, { status: 201 })
      }),
    )

    const { result } = renderHook(() => itemHooks.useCreate(), { wrapper: createWrapper() })

    result.current.mutate({ scopeId: '42', label: 'New Item' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(capturedBody).toEqual({ item: { label: 'New Item' } })
    expect(result.current.data).toEqual({ id: '9', parentId: '42', label: 'New Item' })
  })
})
