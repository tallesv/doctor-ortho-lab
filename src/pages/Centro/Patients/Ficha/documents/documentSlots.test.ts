import { describe, it, expect } from 'vitest'
import { resources } from '@/locales'
import { CATEGORIES, READ_ONLY, SLOTS } from './documentSlots'

describe('documentSlots', () => {
  it('laudo has the three positions in order', () => {
    expect(SLOTS.laudo).toEqual(['laudo_panoramic', 'laudo_tomography', 'other'])
  })

  it('only report is read-only', () => {
    expect(READ_ONLY).toEqual(['report'])
  })

  it('every slot and category has a pt-BR label', () => {
    const docs = resources['pt-BR'].patients.documents as unknown as {
      categories: Record<string, string>
      slots: Record<string, Record<string, string>>
    }
    for (const category of CATEGORIES) {
      expect(docs.categories[category], category).toBeTruthy()
      for (const slot of SLOTS[category]) expect(docs.slots[category][slot], `${category}.${slot}`).toBeTruthy()
    }
  })
})
