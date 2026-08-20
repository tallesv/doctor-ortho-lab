import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { realServiceOrdersHooks } from './index'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))

const RAW_SERVICE_ORDER = {
  id: 3,
  branch_id: 3,
  orthodontist_id: 1,
  order_number: 'OS-2026-001',
  status: 'sent',
  request_date: '2026-08-08',
  response_date: null,
  patient_name: 'Maria Silva',
  age: 14,
  dentition: 'mixed',
  opinion: 'ortho_surgical',
  upper_arch: null,
  lower_arch: null,
  profile_teleradiography: null,
  created_at: '2026-08-08T10:00:00.000Z',
  updated_at: '2026-08-08T10:00:00.000Z',
  branch: { id: 3, documentation_center_id: 4, name: 'Filial Paulista' },
  orthodontist: {
    id: 1,
    name: 'Dr. Exemplo',
    email: 'exemplo@clinicabr.com',
    phone_number: '(11) 99999-9999',
    specialty: 'Ortodontia',
    firebase_id: 'firebase_123456',
  },
}

const server = setupServer(
  http.get('*/service_orders', () => HttpResponse.json([RAW_SERVICE_ORDER])),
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

describe('realServiceOrdersHooks', () => {
  it('useList fetches every service order from the flat, unscoped endpoint', async () => {
    const { result } = renderHook(() => realServiceOrdersHooks.useList(), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual([
      expect.objectContaining({
        id: '3',
        orderNumber: 'OS-2026-001',
        status: 'sent',
        branch: expect.objectContaining({ id: '3', name: 'Filial Paulista' }),
        orthodontist: expect.objectContaining({ id: '1', name: 'Dr. Exemplo' }),
      }),
    ])
  })
})
