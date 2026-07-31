import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Placeholder from './Placeholder'

describe('Placeholder', () => {
  it('renders the title and the "em construção" notice', () => {
    render(<Placeholder title="Visão Geral" />)
    expect(screen.getByRole('heading', { name: 'Visão Geral' })).toBeInTheDocument()
    expect(screen.getByText('Em construção.')).toBeInTheDocument()
  })

  it('renders an optional description', () => {
    render(<Placeholder title="Filiais" description="Gerencie suas filiais." />)
    expect(screen.getByText('Gerencie suas filiais.')).toBeInTheDocument()
  })
})
