import { afterEach, describe, expect, it } from 'vitest'
import i18n, { getCurrentLanguage } from './i18n'

describe('i18n', () => {
  afterEach(async () => {
    await i18n.changeLanguage('pt-BR')
  })

  it('resolves browser languages to supported ones', async () => {
    document.cookie = 'doctor-ortho.lang=; max-age=0'
    const match = (codes: string[]) => i18n.services.languageUtils.getBestMatchFromCodes(codes)
    expect(match(['pt-PT'])).toBe('pt-BR')
    expect(match(['es-MX'])).toBe('es')
    expect(match(['fr-FR'])).toBe('pt-BR')

    await i18n.changeLanguage('es')
    expect(getCurrentLanguage()).toBe('es')
    expect(document.documentElement.lang).toBe('es')
  })
})
