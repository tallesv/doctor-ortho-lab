import { useId, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'

interface FileUploadProps {
  label: string
  value: File | null
  onChange: (file: File | null) => void
  error?: string
  accept?: string
}

export default function FileUpload({ label, value, onChange, error, accept }: FileUploadProps) {
  const { t } = useTranslation()
  const inputId = useId()
  const errorId = `${inputId}-error`
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)

  function openPicker() {
    inputRef.current?.click()
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setIsDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) onChange(file)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openPicker()
    }
  }

  function handleRemove(event: MouseEvent) {
    event.stopPropagation()
    if (inputRef.current) inputRef.current.value = ''
    onChange(null)
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-gray-700 dark:text-gray-300">
        {label}
      </label>
      <div
        role="button"
        tabIndex={0}
        aria-label={t('fileUpload.select', { label })}
        aria-describedby={error ? errorId : undefined}
        onClick={openPicker}
        onKeyDown={handleKeyDown}
        onDragOver={(event) => {
          event.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center text-sm outline-none',
          isDragging
            ? 'border-sky-500 bg-sky-50 dark:bg-sky-950'
            : 'border-gray-300 dark:border-gray-600',
          error && 'border-red-500 dark:border-red-500',
        )}
      >
        {value ? (
          <div className="flex items-center gap-2 text-gray-900 dark:text-gray-100">
            <span>{value.name}</span>
            <button
              type="button"
              onClick={handleRemove}
              aria-label={t('fileUpload.remove', { name: value.name })}
              className="cursor-pointer text-gray-500 hover:text-red-500 dark:text-gray-400"
            >
              ✕
            </button>
          </div>
        ) : (
          <span className="text-gray-500 dark:text-gray-400">
            {t('fileUpload.drop')}
          </span>
        )}
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(event) => onChange(event.target.files?.[0] ?? null)}
        />
      </div>
      {error && (
        <p id={errorId} className="text-xs text-red-500">
          {error}
        </p>
      )}
    </div>
  )
}
