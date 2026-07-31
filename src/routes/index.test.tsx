import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import AppRoutes from './index'
import { useAuth } from '@/hooks/auth'
import type { Role } from '@/@types'

// Bare vi.mock('@/hooks/auth') still imports the real module to infer its
// shape, which transitively imports '@/config/firebase'. That module calls
// `getAuth(app)` at import time, which throws in this environment because no
// .env file is present (only .env.example). Stub it out, same as
// src/routes/ProtectedRoute.test.tsx does.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function mockAuth(role: Role | null) {
  mockedUseAuth.mockReturnValue({
    user: role ? ({ uid: '1' } as never) : null,
    role,
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

describe('AppRoutes', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset()
  })

  it('redirects unauthenticated visitors from a protected route to /login', () => {
    mockAuth(null)
    renderAt('/centro')
    expect(screen.getByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('renders the admin page and admin sidebar when authenticated as admin', () => {
    mockAuth('admin')
    renderAt('/admin/relatorios')
    expect(screen.getByRole('heading', { name: 'Relatórios' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Fila de Solicitações/ })).toBeInTheDocument()
  })

  it("redirects an orthodontist away from an admin route to their own home", () => {
    mockAuth('orthodontist')
    renderAt('/admin')
    expect(screen.getByRole('heading', { name: 'Meus Relatórios' })).toBeInTheDocument()
  })

  it('redirects the root path to the role home', () => {
    mockAuth('documentation_center')
    renderAt('/')
    expect(screen.getByRole('heading', { name: 'Visão Geral' })).toBeInTheDocument()
  })
})
