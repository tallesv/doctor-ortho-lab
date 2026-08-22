import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Wordmark from './Wordmark'

describe('Wordmark', () => {
  it('renders the real logo image with the Doctor Ortho alt text', () => {
    render(<Wordmark />)

    expect(screen.getByAltText('Doctor Ortho')).toBeInTheDocument()
  })

  it('renders a smaller image for size="sm" than for size="lg"', () => {
    const { unmount } = render(<Wordmark size="sm" />)
    expect(screen.getByAltText('Doctor Ortho')).toHaveClass('h-8')
    unmount()

    render(<Wordmark size="lg" />)
    expect(screen.getByAltText('Doctor Ortho')).toHaveClass('h-12')
  })
})
