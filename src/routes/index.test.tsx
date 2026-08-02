import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import AppRoutes from './index'
import { useAuth } from '@/hooks/auth'
import type { Role } from '@/@types'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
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

// Routes that render a page backed by TanStack Query (e.g. /centro/filiais) need
// a provider in scope; wrapping every render keeps future route tests from
// tripping over "No QueryClient set".
function renderAt(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={queryClient}>
        <AppRoutes />
      </QueryClientProvider>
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
