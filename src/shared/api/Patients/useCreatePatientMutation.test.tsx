import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useCreatePatientMutation } from './useCreatePatientMutation'
import { api } from '@/client/api'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api')

const mockedApi = vi.mocked(api)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return Wrapper
}

describe('useCreatePatientMutation', () => {
  beforeEach(() => {
    mockedApi.mockReset()
  })

  it('posts a flat, snake_case body to /users/:firebaseId/patients', async () => {
    mockedApi.mockResolvedValue({
      id: 501,
      name: 'Maria Silva',
      gender: 'Feminino',
      age: 14,
      user_id: 1,
      created_at: '2026-09-15T00:00:00.000Z',
      updated_at: '2026-09-15T00:00:00.000Z',
    })
    const Wrapper = createWrapper()

    const { result } = renderHook(() => useCreatePatientMutation(), { wrapper: Wrapper })

    result.current.mutate({
      firebaseId: 'firebase_ortho_1',
      name: 'Maria Silva',
      age: 14,
      gender: 'Feminino',
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users/firebase_ortho_1/patients', {
      method: 'POST',
      body: JSON.stringify({ name: 'Maria Silva', age: 14, gender: 'Feminino' }),
    })
  })

  it('resolves with the created patient, camelCased', async () => {
    mockedApi.mockResolvedValue({
      id: 501,
      name: 'Maria Silva',
      gender: 'Feminino',
      age: 14,
      user_id: 1,
      created_at: '2026-09-15T00:00:00.000Z',
      updated_at: '2026-09-15T00:00:00.000Z',
    })
    const Wrapper = createWrapper()

    const { result } = renderHook(() => useCreatePatientMutation(), { wrapper: Wrapper })

    result.current.mutate({
      firebaseId: 'firebase_ortho_1',
      name: 'Maria Silva',
      age: 14,
      gender: 'Feminino',
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual({
      id: '501',
      name: 'Maria Silva',
      gender: 'Feminino',
      age: 14,
      userId: '1',
      createdAt: '2026-09-15T00:00:00.000Z',
      updatedAt: '2026-09-15T00:00:00.000Z',
    })
  })

  it('rejects when the request fails, without a toast', async () => {
    mockedApi.mockRejectedValue(new Error('failed'))
    const Wrapper = createWrapper()

    const { result } = renderHook(() => useCreatePatientMutation(), { wrapper: Wrapper })

    result.current.mutate({
      firebaseId: 'firebase_ortho_1',
      name: 'Maria Silva',
      age: 14,
      gender: 'Feminino',
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
  })
})
