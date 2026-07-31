import { describe, it, expect } from 'vitest'
import { getAccessiblePaths } from './getAccessiblePaths'

describe('getAccessiblePaths', () => {
  it('returns only items accessible to the documentation_center role', () => {
    const items = getAccessiblePaths('documentation_center')
    expect(items.map((item) => item.label)).toEqual([
      'Visão Geral',
      'Ordens de Serviço',
      'Ortodontistas',
      'Filiais',
      'Configurações',
    ])
  })

  it('returns only items accessible to the orthodontist role', () => {
    const items = getAccessiblePaths('orthodontist')
    expect(items.map((item) => item.label)).toEqual(['Meus Relatórios', 'Configurações'])
  })

  it('returns an empty array when role is null', () => {
    expect(getAccessiblePaths(null)).toEqual([])
  })
})
