import { describe, it, expect, afterEach } from 'vitest'
import i18n from '@/config/i18n'
import { formatDateOnly } from './formatDateOnly'

describe('formatDateOnly', () => {
  it('formats a YYYY-MM-DD string as DD/MM/YYYY without shifting the day', () => {
    expect(formatDateOnly('2026-08-08')).toBe('08/08/2026')
  })

  it('formats a date at the start of a month correctly', () => {
    expect(formatDateOnly('2026-01-01')).toBe('01/01/2026')
  })

  describe('by language', () => {
    afterEach(async () => {
      await i18n.changeLanguage('pt-BR')
    })

    it('formats as M/D/YYYY in en', async () => {
      await i18n.changeLanguage('en')
      expect(formatDateOnly('2026-03-05')).toBe('3/5/2026')
    })

    it('formats as DD/MM/YYYY in pt-BR', () => {
      expect(formatDateOnly('2026-03-05')).toBe('05/03/2026')
    })
  })
})
