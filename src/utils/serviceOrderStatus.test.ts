import { describe, it, expect } from 'vitest'
import { getAdminStatusLabel, getCenterStatusLabel } from './serviceOrderStatus'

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

describe('getAdminStatusLabel', () => {
  it('maps aguardando_analise to Aguardando análise', () => {
    expect(getAdminStatusLabel('aguardando_analise')).toBe('Aguardando análise')
  })

  it('maps em_analise to Em análise', () => {
    expect(getAdminStatusLabel('em_analise')).toBe('Em análise')
  })

  it('maps concluida to Concluída', () => {
    expect(getAdminStatusLabel('concluida')).toBe('Concluída')
  })
})
