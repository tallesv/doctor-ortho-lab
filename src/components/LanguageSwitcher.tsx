import { useTranslation } from 'react-i18next'
import { supportedLanguages } from '@/locales'

export default function LanguageSwitcher() {
  const { t, i18n } = useTranslation()

  return (
    <select
      value={i18n.resolvedLanguage}
      onChange={(event) => void i18n.changeLanguage(event.target.value)}
      aria-label={t('languageSelector')}
      className="cursor-pointer rounded-md bg-transparent p-2 text-sm text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
    >
      {supportedLanguages.map((lang) => (
        <option key={lang} value={lang} className="text-gray-900">
          {t(`languages.${lang}`)}
        </option>
      ))}
    </select>
  )
}
