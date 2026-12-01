import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { api } from '@/client/api'
import { useUserClinicsQuery } from './useUserClinicsQuery'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/client/api')>()),
  api: vi.fn(),
}))
vi.mock('@/hooks/auth', () => ({ useAuth: () => ({ user: { uid: 'fb' } }) }))

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useUserClinicsQuery', () => {
  beforeEach(() => {
    vi.mocked(api).mockReset()
  })

  it('fetches the user clinics with the actor', async () => {
    vi.mocked(api).mockResolvedValue([{ id: 1, name: 'Pessoal', personal: true }])
    const { result } = renderHook(() => useUserClinicsQuery('7'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(vi.mocked(api).mock.calls[0][0]).toBe('/users/7/clinics?acting_user_firebase_id=fb')
    expect(result.current.data).toEqual([{ id: '1', name: 'Pessoal', personal: true }])
  })

  it('does not fetch without a user id', () => {
    renderHook(() => useUserClinicsQuery(undefined), { wrapper })
    expect(api).not.toHaveBeenCalled()
  })
})
