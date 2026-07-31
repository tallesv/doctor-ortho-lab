import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import { useUserPreRegisterMutation } from './useUserMutation'
import { api } from '@/client/api'

// See useUsersQuery.test.tsx for why @/config/firebase must be mocked here too:
// vi.mock('@/client/api') is an automock, so Vitest still loads the real
// module (which transitively initializes Firebase) to derive the mock shape.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api')
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const mockedApi = vi.mocked(api)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return { Wrapper, invalidateSpy }
}

describe('useUserPreRegisterMutation', () => {
  beforeEach(() => {
    mockedApi.mockReset()
    vi.mocked(toast.success).mockReset()
    vi.mocked(toast.error).mockReset()
  })

  it('posts to /users, invalidates the users query, and shows a success toast', async () => {
    mockedApi.mockResolvedValue({ id: '1' })
    const { Wrapper, invalidateSpy } = createWrapper()

    const { result } = renderHook(() => useUserPreRegisterMutation(), { wrapper: Wrapper })

    result.current.mutate({ email: 'a@b.com', dateOfBirth: '2000-01-01' })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users', {
      method: 'POST',
      body: JSON.stringify({ email: 'a@b.com', dateOfBirth: '2000-01-01' }),
    })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['users'] })
    expect(toast.success).toHaveBeenCalled()
  })

  it('shows an error toast when the request fails', async () => {
    mockedApi.mockRejectedValue(new Error('failed'))
    const { Wrapper } = createWrapper()

    const { result } = renderHook(() => useUserPreRegisterMutation(), { wrapper: Wrapper })

    result.current.mutate({ email: 'a@b.com', dateOfBirth: '2000-01-01' })

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(toast.error).toHaveBeenCalled()
  })
})
