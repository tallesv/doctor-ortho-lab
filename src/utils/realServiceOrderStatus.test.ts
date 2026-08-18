import { describe, it, expect } from 'vitest'
import { getRealStatusLabel } from './realServiceOrderStatus'

describe('getRealStatusLabel', () => {
  it('maps sent to Enviado', () => {
    expect(getRealStatusLabel('sent')).toBe('Enviado')
  })

  it('maps answered to Respondido', () => {
    expect(getRealStatusLabel('answered')).toBe('Respondido')
  })
})
