import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CreditOrderStatusBadge } from './CreditOrderStatusBadge'

describe('CreditOrderStatusBadge', () => {
  it('renders the Pago label with the green status classes for PAID', () => {
    render(<CreditOrderStatusBadge status="PAID" />)

    const badge = screen.getByText('Pago')
    expect(badge).toHaveClass('bg-green-100', 'text-green-800')
  })

  it('renders the Recusado label with the red status classes for DECLINED', () => {
    render(<CreditOrderStatusBadge status="DECLINED" />)

    const badge = screen.getByText('Recusado')
    expect(badge).toHaveClass('bg-red-100', 'text-red-800')
  })

  it('falls back to the raw status with gray classes for an unrecognized status', () => {
    render(<CreditOrderStatusBadge status="IN_ANALYSIS" />)

    const badge = screen.getByText('IN_ANALYSIS')
    expect(badge).toHaveClass('bg-gray-100', 'text-gray-700')
  })
})
