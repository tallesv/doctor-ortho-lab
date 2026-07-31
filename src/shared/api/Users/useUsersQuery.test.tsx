import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useUsersQuery } from './useUsersQuery'
import { api } from '@/client/api'
import type { User } from '@/@types'

// The real `@/client/api` module transitively imports `@/config/firebase`,
// which calls `getAuth(app)` at module load time. In the test environment
// there are no Firebase env vars configured, so that call throws. Since
// `vi.mock('@/client/api')` below is an automock (no factory), Vitest still
// loads the real module to derive the mock shape — so firebase must be
// mocked too. Same pattern as src/client/api.test.ts and src/hooks/auth.test.tsx.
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
