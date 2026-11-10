import { describe, it, expect } from 'vitest'
import i18n from '@/config/i18n'
import { getRealStatusLabel } from './realServiceOrderStatus'

describe('getRealStatusLabel', () => {
  it('maps sent to Enviado', () => {
    expect(getRealStatusLabel('sent')).toBe('Enviado')
  })

  it('maps answered to Respondido', () => {
    expect(getRealStatusLabel('answered')).toBe('Respondido')
  })

  it('translates to English', async () => {
    await i18n.changeLanguage('en')
    try {
      expect(getRealStatusLabel('answered')).toBe('Answered')
    } finally {
      await i18n.changeLanguage('pt-BR')
    }
  })
})
