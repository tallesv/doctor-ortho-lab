import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import { defaultLanguage, defaultNS, resources, supportedLanguages, type Language } from '@/locales'

export const LANGUAGE_COOKIE = 'doctor-ortho.lang'

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    defaultNS,
    supportedLngs: supportedLanguages,
    fallbackLng: defaultLanguage,
    interpolation: { escapeValue: false },
    detection: {
      // Saved choice first, then the browser; "pt"/"pt-PT" resolve to pt-BR
      // and "en-US"/"es-MX" to en/es through supportedLngs.
      order: ['cookie', 'navigator'],
      lookupCookie: LANGUAGE_COOKIE,
      caches: ['cookie'],
      cookieMinutes: 365 * 24 * 60,
    },
  })

export function getCurrentLanguage(): Language {
  return (i18n.resolvedLanguage as Language | undefined) ?? defaultLanguage
}

function syncDocumentLanguage() {
  document.documentElement.lang = getCurrentLanguage()
}

syncDocumentLanguage()
i18n.on('languageChanged', syncDocumentLanguage)

export default i18n
