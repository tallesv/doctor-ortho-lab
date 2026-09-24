import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useCreateCreditOrderMutation } from './useCreateCreditOrderMutation'
import { api } from '@/client/api'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api')

const mockedApi = vi.mocked(api)

const RAW_ORDER = {
  id: 501,
  quantity: 400,
  value: '10000.0',
  status: 'PAID',
  order_transaction: 'txn-1',
  created_at: '2026-09-23T00:00:00.000Z',
  updated_at: '2026-09-23T00:00:00.000Z',
}

const INPUT = {
  firebaseId: 'firebase_centro_1',
  quantity: 400,
  value: 10000,
  cardHolder: 'Maria Silva',
  cardTaxId: '12345678901',
  cardEncrypted: 'encrypted-value',
}

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return { Wrapper, invalidateSpy }
}

describe('useCreateCreditOrderMutation', () => {
  beforeEach(() => {
    mockedApi.mockReset()
  })

  it('posts the exact snake_case order body to /users/:firebaseId/orders', async () => {
    mockedApi.mockResolvedValue(RAW_ORDER)
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateCreditOrderMutation(), { wrapper: Wrapper })

    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users/firebase_centro_1/orders', {
      method: 'POST',
      body: JSON.stringify({
        order: {
          quantity: 400,
          value: 10000,
          credit_card_name_holder: 'Maria Silva',
          credit_card_tax_id: '12345678901',
          // Vitest's default import.meta.env.DEV is `true`, matching this
          // hook's `import.meta.env.DEV ? 'DEV' : 'PROD'` in a real dev build.
          envirionment: 'DEV',
          card_encrypted: 'encrypted-value',
        },
      }),
    })
  })

  it('resolves with the camelCased order, including status', async () => {
    mockedApi.mockResolvedValue({ ...RAW_ORDER, status: 'DECLINED', order_transaction: null })
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateCreditOrderMutation(), { wrapper: Wrapper })

    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual({
      id: '501',
      quantity: 400,
      value: '10000.0',
      status: 'DECLINED',
      orderTransaction: null,
      createdAt: '2026-09-23T00:00:00.000Z',
      updatedAt: '2026-09-23T00:00:00.000Z',
    })
  })

  it('invalidates the user-credit and credit-orders queries for that firebaseId on success', async () => {
    mockedApi.mockResolvedValue(RAW_ORDER)
    const { Wrapper, invalidateSpy } = createWrapper()

    const { result } = renderHook(() => useCreateCreditOrderMutation(), { wrapper: Wrapper })

    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['user-credit', 'firebase_centro_1'] })
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['credit-orders', 'firebase_centro_1'],
    })
  })

  it('rejects when the request fails, without a toast', async () => {
    mockedApi.mockRejectedValue(new Error('failed'))
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useCreateCreditOrderMutation(), { wrapper: Wrapper })

    result.current.mutate(INPUT)

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
