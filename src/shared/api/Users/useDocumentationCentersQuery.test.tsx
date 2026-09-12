import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useDocumentationCentersQuery } from './useDocumentationCentersQuery'
import { api } from '@/client/api'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/client/api')

const mockedApi = vi.mocked(api)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

const RAW_USERS_RESPONSE = {
  total_users: 3,
  users_with_credit: 1,
  users: [
    {
      id: 1,
      name: 'OrtoDoc Imagem',
      email: 'contato@ortodocimagem.com',
      firebase_id: 'firebase_center_1',
      admin: false,
      user_type: 'documentation_center',
    },
    {
      id: 2,
      name: 'Dr. Exemplo',
      email: 'exemplo@clinicabr.com',
      firebase_id: 'firebase_dentist_1',
      admin: false,
      user_type: 'dentist',
    },
    {
      id: 3,
      name: 'Centro Sorriso',
      email: 'contato@sorriso.com',
      firebase_id: 'firebase_center_2',
      admin: false,
      user_type: 'documentation_center',
    },
  ],
}

describe('useDocumentationCentersQuery', () => {
  beforeEach(() => {
    mockedApi.mockReset()
  })

  it('requests /users and returns only documentation_center users, camelCased', async () => {
    mockedApi.mockResolvedValue(RAW_USERS_RESPONSE)

    const { result } = renderHook(() => useDocumentationCentersQuery(), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockedApi).toHaveBeenCalledWith('/users')
    expect(result.current.data).toEqual([
      {
        id: '1',
        name: 'OrtoDoc Imagem',
        email: 'contato@ortodocimagem.com',
        firebaseId: 'firebase_center_1',
        admin: false,
        userType: 'documentation_center',
      },
      {
        id: '3',
        name: 'Centro Sorriso',
        email: 'contato@sorriso.com',
        firebaseId: 'firebase_center_2',
        admin: false,
        userType: 'documentation_center',
      },
    ])
  })
})
