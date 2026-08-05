import { describe, it, expect } from 'vitest'
import { getCenterStatusLabel } from './serviceOrderStatus'

describe('getCenterStatusLabel', () => {
  it('maps aguardando_analise to Enviado', () => {
    expect(getCenterStatusLabel('aguardando_analise')).toBe('Enviado')
  })

  it('maps em_analise to Enviado', () => {
    expect(getCenterStatusLabel('em_analise')).toBe('Enviado')
  })

  it('maps concluida to Respondido', () => {
    expect(getCenterStatusLabel('concluida')).toBe('Respondido')
  })
})
