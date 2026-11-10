import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'

interface SearchSelectProps<T> {
  label: string
  options: T[]
  getOptionKey: (option: T) => string
  getOptionLabel: (option: T) => string
  getOptionSearchText: (option: T) => string
  value: T | null
  onChange: (option: T) => void
  error?: string
  placeholder?: string
  isLoading?: boolean
  disabled?: boolean
}

export default function SearchSelect<T>({
  label,
  options,
  getOptionKey,
  getOptionLabel,
  getOptionSearchText,
  value,
  onChange,
  error,
  placeholder,
  isLoading,
  disabled,
}: SearchSelectProps<T>) {
  const { t } = useTranslation()
  const inputId = useId()
  const errorId = `${inputId}-error`
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)

  const displayValue = isOpen ? query : (value ? getOptionLabel(value) : '')
  const filteredOptions = options.filter((option) =>
    getOptionSearchText(option).toLowerCase().includes(query.toLowerCase()),
  )

  function handleFocus() {
    if (isLoading || disabled) return
    setIsOpen(true)
    setQuery('')
  }

  function handleSelect(option: T) {
    onChange(option)
    setIsOpen(false)
    setQuery('')
  }

  function handleBlur() {
    setIsOpen(false)
    setQuery('')
  }

  return (
    <div className="relative flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-gray-700 dark:text-gray-300">
        {label}
      </label>
      <input
        id={inputId}
        role="combobox"
        aria-expanded={isOpen}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        autoComplete="off"
        disabled={isLoading || disabled}
        value={displayValue}
        placeholder={isLoading ? t('loading') : placeholder}
        onChange={(event) => {
          setQuery(event.target.value)
          setIsOpen(true)
        }}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClick={() => {
          if (isLoading || disabled) return
          if (!isOpen) {
            setIsOpen(true)
            setQuery('')
          }
        }}
        className={cn(
          'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-sky-500 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100',
          error && 'border-red-500 dark:border-red-500',
        )}
      />
      {isOpen && !isLoading && (
        <ul className="absolute top-full z-10 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-700 dark:bg-gray-800">
          {filteredOptions.length === 0 && (
            <li className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">
              {t('searchSelect.noResults')}
            </li>
          )}
          {filteredOptions.map((option) => (
            <li key={getOptionKey(option)}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handleSelect(option)}
                className="block w-full cursor-pointer px-3 py-2 text-left text-sm text-gray-900 hover:bg-gray-100 dark:text-gray-100 dark:hover:bg-gray-700"
              >
                {getOptionLabel(option)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={errorId} className="text-xs text-red-500">
          {error}
        </p>
      )}
    </div>
  )
}
