import { describe, it, expect } from 'vitest'
import { formatDateOnly } from './formatDateOnly'

describe('formatDateOnly', () => {
  it('formats a YYYY-MM-DD string as DD/MM/YYYY without shifting the day', () => {
    expect(formatDateOnly('2026-08-08')).toBe('08/08/2026')
  })

  it('formats a date at the start of a month correctly', () => {
    expect(formatDateOnly('2026-01-01')).toBe('01/01/2026')
  })
})
