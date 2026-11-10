import { describe, it, expect, afterEach } from 'vitest'
import i18n from '@/config/i18n'
import { formatBRL } from './formatCurrency'

describe('formatBRL', () => {
  afterEach(async () => {
    await i18n.changeLanguage('pt-BR')
  })

  it('formats as pt-BR', () => {
    expect(formatBRL(10000).replace(/\u00a0/g, ' ')).toBe('R$ 10.000,00')
  })

  it('formats with en separators', async () => {
    await i18n.changeLanguage('en')
    const out = formatBRL(10000)
    expect(out).toContain('R$')
    expect(out).toContain('10,000.00')
  })
})
