import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Button from '@/components/Button'
import FileUpload from '@/components/Form/FileUpload'
import FileLink from '@/components/FileLink'

interface EditableFileSlotProps {
  label: string
  url: string | null
  onSend: (file: File) => Promise<void>
  accept?: string
  /** Visible text of the sent-file link. Defaults to "Ver arquivo". */
  linkText?: string
  /**
   * Accessible name of the sent-file link. Defaults to "Ver arquivo: {label}". When passing a
   * custom `linkText`, make this start with that text (WCAG "label in name").
   */
  linkAriaLabel?: string
}

export default function EditableFileSlot({
  label,
  url,
  onSend,
  accept,
  linkText,
  linkAriaLabel,
}: EditableFileSlotProps) {
  const { t } = useTranslation('serviceOrders')
  const [file, setFile] = useState<File | null>(null)
  const [replacing, setReplacing] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState(false)

  const editing = !url || replacing
  const actionLabel = url ? t('file.replace') : t('file.send')

  function handleCancel() {
    setFile(null)
    setError(false)
    setReplacing(false)
  }

  async function handleSend() {
    if (!file) return
    setIsSending(true)
    setError(false)
    try {
      await onSend(file)
      setFile(null)
      setReplacing(false)
    } catch {
      setError(true)
    } finally {
      setIsSending(false)
    }
  }

  if (!editing) {
    return (
      <div className="@container flex min-w-0 flex-col gap-1">
        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</span>
        {/* Side by side whenever the slot fits both (incl. a 375px phone); stacked only in
            slots narrower than 16rem so the button never overflows the card. */}
        <div className="flex flex-col items-start gap-2 @3xs:flex-row @3xs:gap-3">
          <FileLink
            href={url}
            aria-label={linkAriaLabel ?? t('file.viewAria', { label })}
            className="min-w-0"
          >
            {linkText ?? t('file.view')}
          </FileLink>
          <Button
            type="button"
            variant="secondary"
            aria-label={t('file.replaceAria', { label })}
            className="shrink-0"
            onClick={() => setReplacing(true)}
          >
            {t('file.replace')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <FileUpload label={label} value={file} onChange={setFile} accept={accept} />
      {error && <p className="text-xs text-red-600 dark:text-red-400">{t('file.sendError')}</p>}
      <div className="flex gap-2">
        <Button
          type="button"
          disabled={!file}
          isLoading={isSending}
          aria-label={url ? t('file.replaceAria', { label }) : t('file.sendAria', { label })}
          onClick={handleSend}
        >
          {isSending ? t('file.sending') : actionLabel}
        </Button>
        {url && (
          <Button
            type="button"
            variant="secondary"
            disabled={isSending}
            aria-label={t('file.cancelAria', { label })}
            onClick={handleCancel}
          >
            {t('file.cancel')}
          </Button>
        )}
      </div>
    </div>
  )
}
