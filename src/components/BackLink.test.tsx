import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import BackLink from './BackLink'

describe('BackLink', () => {
  it('renders an accessible "Voltar" link to the given target', () => {
    render(
      <MemoryRouter>
        <BackLink to="/centro/ordens-de-servico?branchId=3" />
      </MemoryRouter>,
    )

    const link = screen.getByRole('link', { name: 'Voltar' })
    expect(link).toHaveAttribute('href', '/centro/ordens-de-servico?branchId=3')
    expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('is styled like the secondary button in both themes, with a visible focus ring', () => {
    render(
      <MemoryRouter>
        <BackLink to="/admin" />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Voltar' })).toHaveClass(
      'border-gray-300',
      'text-gray-700',
      'dark:border-gray-600',
      'dark:text-gray-300',
      'focus-visible:ring-2',
    )
  })
})
