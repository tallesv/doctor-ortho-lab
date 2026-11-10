import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const SIZE_CLASSES = {
  md: 'max-w-md',
  lg: 'max-w-2xl',
} as const

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  size?: keyof typeof SIZE_CLASSES
}

export default function Modal({ open, onClose, title, children, size = 'md' }: ModalProps) {
  const { t } = useTranslation()
  const panelRef = useRef<HTMLDivElement>(null)
  const previouslyFocusedRef = useRef<HTMLElement | null>(null)
  // Backdrop-click-to-close must require BOTH the mousedown and the click to
  // land on the backdrop. Otherwise a drag that starts inside a text input and
  // releases outside the panel produces a click whose target is the backdrop,
  // silently closing the modal and discarding the user's input.
  const [mouseDownOnBackdrop, setMouseDownOnBackdrop] = useState(false)

  useEffect(() => {
    if (!open) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  // Move focus into the panel on open and restore it to the triggering element
  // on close. This is not a full Tab-cycling focus trap — deliberately out of
  // scope — but it makes `aria-modal="true"` minimally honest.
  useEffect(() => {
    if (!open) return

    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    panelRef.current?.focus()

    return () => {
      previouslyFocusedRef.current?.focus()
      previouslyFocusedRef.current = null
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => setMouseDownOnBackdrop(event.target === event.currentTarget)}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        if (mouseDownOnBackdrop) onClose()
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${SIZE_CLASSES[size]} rounded-2xl border border-gray-200 bg-white p-6 shadow-lg outline-none dark:border-gray-700 dark:bg-gray-800`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('modal.close')}
            className="cursor-pointer rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-300"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
