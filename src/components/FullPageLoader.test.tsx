import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import FullPageLoader from './FullPageLoader'

describe('FullPageLoader', () => {
  it('renders a status region announcing the app is loading', () => {
    render(<FullPageLoader />)

    expect(screen.getByRole('status', { name: 'Carregando' })).toBeInTheDocument()
  })
})
