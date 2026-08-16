import { describe, it, expect } from 'vitest'
import { keysToCamelCase, keysToSnakeCase } from './caseTransform'

describe('keysToCamelCase', () => {
  it('converts snake_case keys to camelCase', () => {
    expect(keysToCamelCase({ documentation_center_id: '4', created_at: '2026-01-01' })).toEqual({
      documentationCenterId: '4',
      createdAt: '2026-01-01',
    })
  })

  it('stringifies numeric id-like fields (id, and keys ending in Id)', () => {
    expect(keysToCamelCase({ id: 3, branch_id: 7, name: 'x' })).toEqual({
      id: '3',
      branchId: '7',
      name: 'x',
    })
  })

  it('recurses into nested objects', () => {
    expect(
      keysToCamelCase({
        id: 3,
        branch: { id: 5, documentation_center_id: 4, name: 'Filial' },
      }),
    ).toEqual({
      id: '3',
      branch: { id: '5', documentationCenterId: '4', name: 'Filial' },
    })
  })

  it('recurses into arrays', () => {
    expect(keysToCamelCase([{ order_number: 'OS-1' }, { order_number: 'OS-2' }])).toEqual([
      { orderNumber: 'OS-1' },
      { orderNumber: 'OS-2' },
    ])
  })

  it('is a no-op on already-camelCase keys (safe if ever applied to already-transformed data)', () => {
    expect(keysToCamelCase({ branchId: 'abc', name: 'x' })).toEqual({ branchId: 'abc', name: 'x' })
  })

  it('leaves non-id numeric fields untouched', () => {
    expect(keysToCamelCase({ age: 14 })).toEqual({ age: 14 })
  })

  it('leaves null and primitive values untouched', () => {
    expect(keysToCamelCase(null)).toBeNull()
    expect(keysToCamelCase('plain string')).toBe('plain string')
  })
})

describe('keysToSnakeCase', () => {
  it('converts camelCase keys to snake_case', () => {
    expect(keysToSnakeCase({ documentationCenterId: '4', createdAt: '2026-01-01' })).toEqual({
      documentation_center_id: '4',
      created_at: '2026-01-01',
    })
  })

  it('does not convert id-valued fields back to numbers', () => {
    expect(keysToSnakeCase({ branchId: '7' })).toEqual({ branch_id: '7' })
  })

  it('recurses into nested objects and arrays', () => {
    expect(keysToSnakeCase({ items: [{ orderNumber: 'OS-1' }] })).toEqual({
      items: [{ order_number: 'OS-1' }],
    })
  })
})
