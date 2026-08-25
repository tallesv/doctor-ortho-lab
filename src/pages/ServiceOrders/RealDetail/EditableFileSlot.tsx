import { useState } from 'react'
import Button from '@/components/Button'
import FileUpload from '@/components/Form/FileUpload'

interface EditableFileSlotProps {
  label: string
  url: string | null
  onSend: (file: File) => Promise<void>
  accept?: string
}

export default function EditableFileSlot({ label, url, onSend, accept }: EditableFileSlotProps) {
  const [file, setFile] = useState<File | null>(null)
  const [replacing, setReplacing] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState(false)

  const editing = !url || replacing
  const actionLabel = url ? 'Substituir' : 'Enviar'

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
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</span>
        <div className="flex items-center gap-3">
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label={`Ver arquivo: ${label}`}
            className="text-sm text-sky-600 hover:underline dark:text-sky-400"
          >
            Ver arquivo
          </a>
          <Button
            type="button"
            variant="secondary"
            aria-label={`Substituir ${label}`}
            onClick={() => setReplacing(true)}
          >
            Substituir
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <FileUpload label={label} value={file} onChange={setFile} accept={accept} />
      {error && (
        <p className="text-xs text-red-600 dark:text-red-400">
          Não foi possível enviar o arquivo. Tente novamente.
        </p>
      )}
      <div className="flex gap-2">
        <Button
          type="button"
          disabled={!file}
          isLoading={isSending}
          aria-label={`${actionLabel} ${label}`}
          onClick={handleSend}
        >
          {isSending ? 'Enviando...' : actionLabel}
        </Button>
        {url && (
          <Button
            type="button"
            variant="secondary"
            disabled={isSending}
            aria-label={`Cancelar substituição de ${label}`}
            onClick={handleCancel}
          >
            Cancelar
          </Button>
        )}
      </div>
    </div>
  )
}
