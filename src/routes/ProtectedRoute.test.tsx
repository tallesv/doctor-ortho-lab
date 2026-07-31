import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router'
import { ProtectedRoute } from './ProtectedRoute'
import { useAuth } from '@/hooks/auth'
import type { Role } from '@/@types'

// Automocking '@/hooks/auth' below still imports the real module to infer its
// shape, which transitively imports '@/config/firebase'. That module calls
// `getAuth(app)` at import time, which throws in this environment because no
// .env file is present (only .env.example). Stub it out, same as
// src/hooks/auth.test.tsx does.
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

  it('renders no protected content while auth is resolving', () => {
    mockedUseAuth.mockReturnValue({ user: null, role: null, loading: true, signIn: vi.fn(), signOut: vi.fn() })
    renderProtected(['admin'])
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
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
