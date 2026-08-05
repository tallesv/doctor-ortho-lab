import { describe, it, expect, vi, beforeAll, afterEach, afterAll } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { setupServer } from 'msw/node'
import { toast } from 'sonner'
import { useMarkServiceOrderViewed, useSendReportMutation } from './index'
import { serviceOrdersHandlers } from '@/mocks/handlers/serviceOrders'
import { serviceOrdersFixture, resetServiceOrdersFixture } from '@/mocks/data/serviceOrders'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const server = setupServer(...serviceOrdersHandlers)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => {
  server.resetHandlers()
  resetServiceOrdersFixture()
  vi.mocked(toast.success).mockReset()
  vi.mocked(toast.error).mockReset()
})
afterAll(() => server.close())

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('useMarkServiceOrderViewed', () => {
  it('clears adminChanged without showing a toast', async () => {
    const target = serviceOrdersFixture.find((os) => os.adminChanged)
    if (!target) throw new Error('fixture must seed at least one adminChanged OS')

    const { result } = renderHook(() => useMarkServiceOrderViewed(), { wrapper: createWrapper() })

    result.current.mutate(target.id)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data?.adminChanged).toBe(false)
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })
})

describe('useSendReportMutation', () => {
  it('attaches both reports, marks the OS concluded and changed, and toasts success', async () => {
    const target = serviceOrdersFixture.find((os) => os.status !== 'concluida')
    if (!target) throw new Error('fixture must seed at least one non-concluded OS')

    const { result } = renderHook(() => useSendReportMutation(), { wrapper: createWrapper() })

    result.current.mutate({
      id: target.id,
      diagnosticReportUrl: 'https://example.com/diag.pdf',
      treatmentPlanReportUrl: 'https://example.com/plano.pdf',
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data?.status).toBe('concluida')
    expect(result.current.data?.adminChanged).toBe(true)
    expect(result.current.data?.diagnosticReportUrl).toBe('https://example.com/diag.pdf')
    expect(toast.success).toHaveBeenCalledWith('Relatórios enviados com sucesso.')
  })
})
