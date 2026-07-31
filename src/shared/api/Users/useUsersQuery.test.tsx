import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useUsersQuery } from './useUsersQuery'
import { api } from '@/client/api'
import type { User } from '@/@types'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api')

const mockedApi = vi.mocked(api)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('useUsersQuery', () => {
  beforeEach(() => {
    mockedApi.mockReset()
  })

  it('requests /users with the given query params and returns the result', async () => {
    const users: User[] = [
      { id: '1', email: 'a@b.com', cpf: '123', dateOfBirth: '2000-01-01', role: 'orthodontist', createdAt: 'x' },
    ]
    mockedApi.mockResolvedValue(users)

    const { result } = renderHook(() => useUsersQuery({ email: 'a@b.com' }), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users?email=a%40b.com')
    expect(result.current.data).toEqual(users)
  })

  it('does not fire a request when no search params are given', async () => {
    mockedApi.mockResolvedValue([])

    const { result } = renderHook(() => useUsersQuery(), { wrapper: createWrapper() })

    await waitFor(() => expect(result.current.fetchStatus).toBe('idle'))

    expect(mockedApi).not.toHaveBeenCalled()
    expect(result.current.isPending).toBe(true)
  })

  it('omits params with an undefined value from the query string', async () => {
    mockedApi.mockResolvedValue([])

    const { result } = renderHook(() => useUsersQuery({ email: 'a@b.com', cpf: undefined }), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    const [calledUrl] = mockedApi.mock.calls[0]
    expect(calledUrl).not.toContain('undefined')
    expect(calledUrl).toBe('/users?email=a%40b.com')
  })
})
