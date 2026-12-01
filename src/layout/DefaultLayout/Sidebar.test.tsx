import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import Sidebar from './Sidebar'

describe('Sidebar', () => {
  it('renders the nav items accessible to the given role, expanded', () => {
    render(
      <MemoryRouter>
        <Sidebar role="documentation_center" collapsed={false} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: /Ordens de Serviço/ })).toHaveAttribute(
      'href',
      '/centro/ordens-de-servico',
    )
    expect(screen.getByRole('link', { name: /Pacientes/ })).toHaveAttribute('href', '/centro/pacientes')
    expect(screen.getByRole('link', { name: /Filiais/ })).toHaveAttribute('href', '/centro/filiais')
    expect(screen.queryByText('Fila de Solicitações')).not.toBeInTheDocument()
  })

  it('hides text labels when collapsed but keeps an accessible name', () => {
    render(
      <MemoryRouter>
        <Sidebar role="documentation_center" collapsed />
      </MemoryRouter>,
    )

    // The visible <span> label is gone...
    expect(screen.queryByText('Ordens de Serviço')).not.toBeInTheDocument()
    // ...but the icon-only link is still named for screen readers.
    expect(screen.getByRole('link', { name: 'Ordens de Serviço' })).toHaveAttribute(
      'href',
      '/centro/ordens-de-servico',
    )
  })

  it('renders nothing when role is null', () => {
    render(
      <MemoryRouter>
        <Sidebar role={null} collapsed={false} />
      </MemoryRouter>,
    )

    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })
})
