import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useUpdateUserCreditMutation } from './useUpdateUserCreditMutation'
import { api } from '@/client/api'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api')

const mockedApi = vi.mocked(api)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return { Wrapper, invalidateSpy }
}

describe('useUpdateUserCreditMutation', () => {
  beforeEach(() => {
    mockedApi.mockReset()
  })

  it('sends a flat PATCH with the new credit_amount to /users/:firebaseId', async () => {
    mockedApi.mockResolvedValue({})
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useUpdateUserCreditMutation(), { wrapper: Wrapper })

    result.current.mutate({ firebaseId: 'firebase_centro_1', creditAmount: 9 })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users/firebase_centro_1', {
      method: 'PATCH',
      body: JSON.stringify({ credit_amount: 9 }),
    })
  })

  it('invalidates the user-credit query for that firebaseId on success', async () => {
    mockedApi.mockResolvedValue({})
    const { Wrapper, invalidateSpy } = createWrapper()

    const { result } = renderHook(() => useUpdateUserCreditMutation(), { wrapper: Wrapper })

    result.current.mutate({ firebaseId: 'firebase_centro_1', creditAmount: 9 })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['user-credit', 'firebase_centro_1'] })
  })

  it('rejects when the request fails, without a toast', async () => {
    mockedApi.mockRejectedValue(new Error('failed'))
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useUpdateUserCreditMutation(), { wrapper: Wrapper })

    result.current.mutate({ firebaseId: 'firebase_centro_1', creditAmount: 9 })

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
