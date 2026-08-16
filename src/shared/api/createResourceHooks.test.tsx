import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { toast } from 'sonner'
import { createResourceHooks } from './createResourceHooks'
import type { ServiceOrder } from '@/@types'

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

const server = setupServer(
  http.get('*/widgets', () => HttpResponse.json(widgetsFixture)),
  http.post('*/widgets', async ({ request }) => {
    const input = (await request.json()) as { name: string }
    return HttpResponse.json({ id: 'w3', ...input }, { status: 201 })
  }),
  http.get('*/service-orders', () =>
    HttpResponse.json<ServiceOrder[]>([
      {
        id: 'os-1',
        number: 'OS-0001',
        branchId: 'branch-1',
        branchName: 'Unidade Matriz',
        documentationCenterName: 'OrtoDoc Imagem',
        orthodontistName: 'Dra. Beatriz Nogueira',
        orthodontistEmail: 'beatriz.nogueira@clinica.com.br',
        dentition: 'permanente',
        planningOpinion: 'ortodontico',
        status: 'aguardando_analise',
        adminChanged: false,
        files: {
          upperArchScan: 'arco_superior.stl',
          lowerArchScan: 'arco_inferior.stl',
          cephalometric: 'telerradiografia.jpg',
        },
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]),
  ),
  http.post('*/service-orders', async ({ request }) => {
    const input = (await request.json()) as object
    return HttpResponse.json(
      { id: 'os-2', createdAt: '2026-01-02T00:00:00.000Z', ...input },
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

describe('createResourceHooks — generalizes to a Service Orders-shaped resource', () => {
  type CreateServiceOrderInput = Omit<ServiceOrder, 'id' | 'createdAt'>

  const serviceOrderHooks = createResourceHooks<ServiceOrder, CreateServiceOrderInput>(
    'service-orders',
    { entityLabel: 'Ordem de Serviço' },
  )

  it('useList resolves the real ServiceOrder type, including its status field', async () => {
    const { result } = renderHook(() => serviceOrderHooks.useList(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data?.[0].status).toBe('aguardando_analise')
  })

  it('useCreate accepts a ServiceOrder-shaped input and posts it', async () => {
    const { result } = renderHook(() => serviceOrderHooks.useCreate(), { wrapper: createWrapper() })

    result.current.mutate({
      number: 'OS-0002',
      branchId: 'branch-1',
      branchName: 'Unidade Matriz',
      documentationCenterName: 'OrtoDoc Imagem',
      orthodontistName: 'Dr. Rafael Tomizawa',
      orthodontistEmail: 'rafael.tomizawa@clinica.com.br',
      dentition: 'permanente',
      planningOpinion: 'ortodontico',
      status: 'aguardando_analise',
      adminChanged: false,
      files: {
        upperArchScan: 'arco_superior.stl',
        lowerArchScan: 'arco_inferior.stl',
        cephalometric: 'telerradiografia.jpg',
      },
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.number).toBe('OS-0002')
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
