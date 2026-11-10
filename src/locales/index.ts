import ptBRCommon from './pt-BR/common.json'
import enCommon from './en/common.json'
import esCommon from './es/common.json'

export const supportedLanguages = ['pt-BR', 'en', 'es'] as const

export type Language = (typeof supportedLanguages)[number]

export const defaultLanguage: Language = 'pt-BR'

export const defaultNS = 'common'

// pt-BR is the source of truth: its shape types every `t()` key, and the
// other languages must mirror it (enforced by locales.test.ts).
export const resources = {
  'pt-BR': { common: ptBRCommon },
  en: { common: enCommon },
  es: { common: esCommon },
} as const
