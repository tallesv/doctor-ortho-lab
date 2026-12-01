import { describe, it, expect } from 'vitest'
import { getAccessiblePaths } from './getAccessiblePaths'

describe('getAccessiblePaths', () => {
  it('returns only items accessible to the documentation_center role', () => {
    const items = getAccessiblePaths('documentation_center')
    expect(items.map((item) => item.labelKey)).toEqual([
      'nav.patients',
      'nav.serviceOrders',
      'nav.branches',
      'nav.registerOrthodontist',
      'nav.credits',
    ])
  })

  it('returns only items accessible to the admin role', () => {
    const items = getAccessiblePaths('admin')
    expect(items.map((item) => item.labelKey)).toEqual([
      'nav.queue',
      'nav.documentationCenters',
      'nav.registerOrthodontist',
    ])
  })

  it('returns an empty array when role is null', () => {
    expect(getAccessiblePaths(null)).toEqual([])
  })
})
