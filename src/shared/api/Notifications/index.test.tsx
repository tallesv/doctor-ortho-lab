import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import {
  useNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkNotificationsReadMutation,
} from './index'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))

// Cópia fiel do que o Rails devolve: snake_case e ids inteiros, não strings.
const BACKEND_PAYLOAD = {
  unread_count: 2,
  unread_by_branch: { '7': 2 },
  notifications: [
    {
      id: 31,
      event: 'answered',
      created_at: '2026-10-15T12:00:00.000Z',
      read: false,
      branch: { id: 7, name: 'Filial Teste 01' },
      service_order: {
        id: 42,
        order_number: 'OS-2026-011',
        patient_name: 'Maria Silva',
        status: 'answered',
      },
    },
  ],
}

const server = setupServer(
  http.get('*/users/:firebaseId/notifications', () => HttpResponse.json(BACKEND_PAYLOAD)),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

describe('useNotificationsQuery', () => {
  it('camelizes the backend payload, including the nested service order', async () => {
    const { result } = renderHook(() => useNotificationsQuery('fb_centro'), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data?.unreadCount).toBe(2)
    expect(result.current.data?.unreadByBranch).toEqual({ '7': 2 })
    expect(result.current.data?.notifications[0]).toMatchObject({
      event: 'answered',
      read: false,
      branch: { name: 'Filial Teste 01' },
      serviceOrder: { orderNumber: 'OS-2026-011', patientName: 'Maria Silva' },
    })
  })

  it('keeps the branch counter addressable by the branch id the API returns', async () => {
    const { result } = renderHook(() => useNotificationsQuery('fb_centro'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    const branchIdFromApi = BACKEND_PAYLOAD.notifications[0].branch.id
    expect(result.current.data?.unreadByBranch[branchIdFromApi]).toBe(2)
  })

  it('always opts in to the LAB evaluation events', async () => {
    let include: string | null | undefined
    server.use(
      http.get('*/users/:firebaseId/notifications', ({ request }) => {
        include = new URL(request.url).searchParams.get('include')
        return HttpResponse.json(BACKEND_PAYLOAD)
      }),
    )

    const { result } = renderHook(() => useNotificationsQuery('fb_centro'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(include).toBe('lab_evaluations')
  })

  it('stays idle until there is a signed-in user', () => {
    const { result } = renderHook(() => useNotificationsQuery(undefined), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })
})

describe('notification read mutations', () => {
  it('marks a single notification read on its own endpoint', async () => {
    let method: string | undefined
    let url: string | undefined
    server.use(
      http.patch('*/users/:firebaseId/notifications/:id/read', ({ request }) => {
        method = request.method
        url = new URL(request.url).pathname
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const { result } = renderHook(() => useMarkNotificationReadMutation('fb_centro'), { wrapper })
    result.current.mutate('31')

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(method).toBe('PATCH')
    expect(url).toBe('/users/fb_centro/notifications/31/read')
  })

  it('scopes read_all to one branch when a branch is given', async () => {
    let body: unknown
    let include: string | null | undefined
    server.use(
      http.post('*/users/:firebaseId/notifications/read_all', async ({ request }) => {
        body = await request.json()
        include = new URL(request.url).searchParams.get('include')
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const { result } = renderHook(() => useMarkNotificationsReadMutation('fb_centro'), { wrapper })
    result.current.mutate('7')

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(body).toEqual({ branch_id: '7' })
    // marcar tudo também cobre os eventos de avaliação que este sininho mostra
    expect(include).toBe('lab_evaluations')
  })

  it('sends an empty body to read_all when marking everything', async () => {
    let body: unknown
    server.use(
      http.post('*/users/:firebaseId/notifications/read_all', async ({ request }) => {
        body = await request.json()
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const { result } = renderHook(() => useMarkNotificationsReadMutation('fb_centro'), { wrapper })
    result.current.mutate(undefined)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(body).toEqual({})
  })
})
