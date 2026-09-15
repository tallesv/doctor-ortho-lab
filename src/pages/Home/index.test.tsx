import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import HomePage from './index'
import { useAuth } from '@/hooks/auth'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('@/hooks/auth')

const mockedUseAuth = vi.mocked(useAuth)

function renderHome(role: 'documentation_center' | 'admin' | null) {
  mockedUseAuth.mockReturnValue({
    user: role ? ({ uid: '1' } as never) : null,
    role,
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  )
}

describe('HomePage', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset()
  })

  it('renders a heading', () => {
    renderHome('documentation_center')
    expect(screen.getByRole('heading', { name: 'Início' })).toBeInTheDocument()
  })

  it('lists every page accessible to the documentation_center role, linking to each', () => {
    renderHome('documentation_center')

    expect(screen.getByRole('link', { name: /Visão Geral/ })).toHaveAttribute('href', '/centro')
    expect(screen.getByRole('link', { name: /Ordens de Serviço/ })).toHaveAttribute(
      'href',
      '/centro/ordens-de-servico',
    )
    expect(screen.getByRole('link', { name: /Filiais/ })).toHaveAttribute('href', '/centro/filiais')
    expect(screen.getByRole('link', { name: /Cadastrar Ortodontista/ })).toHaveAttribute(
      'href',
      '/centro/ortodontistas',
    )
  })

  it('lists every page accessible to the admin role, linking to each', () => {
    renderHome('admin')

    expect(screen.getByRole('link', { name: /Fila de Solicitações/ })).toHaveAttribute(
      'href',
      '/admin',
    )
    expect(screen.getByRole('link', { name: /Centros de Documentação/ })).toHaveAttribute(
      'href',
      '/admin/centros-de-documentacao',
    )
    expect(screen.queryByRole('link', { name: /Filiais/ })).not.toBeInTheDocument()
  })

  it('renders no page links when role is null', () => {
    renderHome(null)
    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })
})
