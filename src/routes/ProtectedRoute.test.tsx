import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router'
import { ProtectedRoute } from './ProtectedRoute'
import { useAuth } from '@/hooks/auth'
import type { Role } from '@/@types'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function renderProtected(allowedRoles: Role[], initialPath = '/protected') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<ProtectedRoute allowedRoles={allowedRoles} />}>
          <Route path="/protected" element={<div>Protected content</div>} />
        </Route>
        <Route path="/login" element={<div>Login page</div>} />
        <Route path="/centro" element={<div>Centro home</div>} />
        <Route path="/orto" element={<div>Orto home</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset()
  })

  it('renders a loading state, not protected content, while auth is resolving', () => {
    mockedUseAuth.mockReturnValue({ user: null, role: null, loading: true, signIn: vi.fn(), signOut: vi.fn() })
    renderProtected(['admin'])
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
  })

  it('redirects to /login when unauthenticated', () => {
    mockedUseAuth.mockReturnValue({ user: null, role: null, loading: false, signIn: vi.fn(), signOut: vi.fn() })
    renderProtected(['admin'])
    expect(screen.getByText('Login page')).toBeInTheDocument()
  })

  it("redirects to the user's home when authenticated with the wrong role", () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: '1' } as never,
      role: 'orthodontist',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderProtected(['admin'])
    expect(screen.getByText('Orto home')).toBeInTheDocument()
  })

  it('renders the protected content when the role matches', () => {
    mockedUseAuth.mockReturnValue({
      user: { uid: '1' } as never,
      role: 'admin',
      loading: false,
      signIn: vi.fn(),
      signOut: vi.fn(),
    })
    renderProtected(['admin'])
    expect(screen.getByText('Protected content')).toBeInTheDocument()
  })
})
