import { describe, expect, it } from 'vitest'
import { resources, supportedLanguages } from '@/locales'

function collectKeys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix]
  return Object.entries(value).flatMap(([key, child]) =>
    collectKeys(child, prefix ? `${prefix}.${key}` : key),
  )
}

describe('locales', () => {
  const source = resources['pt-BR']

  it.each(supportedLanguages.filter((language) => language !== 'pt-BR'))(
    '%s has exactly the same keys as pt-BR',
    (language) => {
      const translated = resources[language]
      expect(Object.keys(translated).sort()).toEqual(Object.keys(source).sort())

      Object.keys(source).forEach((namespace) => {
        const ns = namespace as keyof typeof source
        expect(collectKeys(translated[ns]).sort()).toEqual(collectKeys(source[ns]).sort())
      })
    },
  )
})
