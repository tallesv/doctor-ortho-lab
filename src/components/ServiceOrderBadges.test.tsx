import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ServiceOrderStatusBadge, ServiceOrderNumberBadge } from './ServiceOrderBadges'

describe('ServiceOrderStatusBadge', () => {
  it('renders the Enviado label with the gray status classes for sent', () => {
    render(<ServiceOrderStatusBadge status="sent" />)

    const badge = screen.getByText('Enviado')
    expect(badge).toHaveClass('bg-gray-100', 'text-gray-700')
  })

  it('renders the Respondido label with the green status classes for answered', () => {
    render(<ServiceOrderStatusBadge status="answered" />)

    const badge = screen.getByText('Respondido')
    expect(badge).toHaveClass('bg-green-100', 'text-green-800')
  })
})

describe('ServiceOrderNumberBadge', () => {
  it('renders the order number as a bordered chip', () => {
    render(<ServiceOrderNumberBadge orderNumber="OS-2026-010" />)

    const badge = screen.getByText('OS-2026-010')
    expect(badge).toHaveClass('font-mono', 'rounded-md', 'border')
  })
})
