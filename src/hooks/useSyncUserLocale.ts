import { useEffect } from 'react'
import { api } from '@/client/api'
import i18n, { getCurrentLanguage } from '@/config/i18n'
import { supportedLanguages, type Language } from '@/locales'

function saveLocale(firebaseId: string, locale: string) {
  api(`/users/${firebaseId}`, { method: 'PATCH', body: JSON.stringify({ locale }) }).catch(
    (error) => console.error('Could not save the user language', error),
  )
}

function isLanguage(value: string | null | undefined): value is Language {
  return supportedLanguages.includes(value as Language)
}

// The language saved on the account wins over the device's. The account is
// only written when it has no (valid) language yet or the user picks one.
export function useSyncUserLocale(
  firebaseId: string | undefined,
  savedLocale: string | null | undefined,
) {
  useEffect(() => {
    if (!firebaseId) return undefined

    // The change this hook makes itself must not be saved back.
    let applying: Language | undefined

    const onLanguageChanged = () => {
      const current = getCurrentLanguage()
      if (current === applying) {
        applying = undefined
        return
      }
      saveLocale(firebaseId, current)
    }
    // Listen first: i18next may emit languageChanged synchronously.
    i18n.on('languageChanged', onLanguageChanged)

    if (!isLanguage(savedLocale)) {
      saveLocale(firebaseId, getCurrentLanguage())
    } else if (getCurrentLanguage() !== savedLocale) {
      applying = savedLocale
      void i18n.changeLanguage(savedLocale)
    }

    return () => i18n.off('languageChanged', onLanguageChanged)
  }, [firebaseId, savedLocale])
}
