import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import UpdatedDot from './UpdatedDot'

describe('UpdatedDot', () => {
  it('renders nothing when there is no update', () => {
    const { container } = render(<UpdatedDot count={0} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing when the count is absent', () => {
    const { container } = render(<UpdatedDot />)
    expect(container).toBeEmptyDOMElement()
  })

  it('announces a single update in the singular', () => {
    render(<UpdatedDot count={1} />)
    expect(screen.getByRole('status')).toHaveAccessibleName('1 atualização recente')
  })

  it('announces several updates in the plural', () => {
    render(<UpdatedDot count={3} />)
    expect(screen.getByRole('status')).toHaveAccessibleName('3 atualizações recentes')
  })

  it('only animates when the viewer has not asked for reduced motion', () => {
    const { container } = render(<UpdatedDot count={1} />)
    expect(container.querySelector('.motion-safe\\:animate-ping')).toBeInTheDocument()
  })
})
