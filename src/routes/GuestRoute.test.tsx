import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router'
import { GuestRoute } from './GuestRoute'
import { useAuth } from '@/hooks/auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function renderGuest(initialPath = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<div>Login page</div>} />
        </Route>
        <Route path="/" element={<div>Root</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('GuestRoute', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset()
  })

  it('renders a loading state, not nested content, while auth is resolving', () => {
    mockedUseAuth.mockReturnValue({
      user: null,
      role: null,
      loading: true,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderGuest()
    expect(screen.queryByText('Login page')).not.toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
  })

  it('redirects to / when already authenticated', () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: '1' } as never,
      role: 'admin',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderGuest()
    expect(screen.getByText('Root')).toBeInTheDocument()
    expect(screen.queryByText('Login page')).not.toBeInTheDocument()
  })

  it('renders the nested route when unauthenticated', () => {
    mockedUseAuth.mockReturnValue({
      user: null,
      role: null,
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderGuest()
    expect(screen.getByText('Login page')).toBeInTheDocument()
  })
})
