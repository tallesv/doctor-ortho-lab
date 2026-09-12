import { describe, it, expect } from 'vitest'
import { getAccessiblePaths } from './getAccessiblePaths'

describe('getAccessiblePaths', () => {
  it('returns only items accessible to the documentation_center role', () => {
    const items = getAccessiblePaths('documentation_center')
    expect(items.map((item) => item.label)).toEqual([
      'Visão Geral',
      'Ordens de Serviço',
      'Filiais',
      'Cadastrar Ortodontista',
    ])
  })

  it('returns only items accessible to the orthodontist role', () => {
    const items = getAccessiblePaths('orthodontist')
    expect(items.map((item) => item.label)).toEqual(['Meus Relatórios'])
  })

  it('returns only items accessible to the admin role', () => {
    const items = getAccessiblePaths('admin')
    expect(items.map((item) => item.label)).toEqual([
      'Fila de Solicitações',
      'Centros de Documentação',
      'Cadastrar Ortodontista',
    ])
  })

  it('returns an empty array when role is null', () => {
    expect(getAccessiblePaths(null)).toEqual([])
  })
})
