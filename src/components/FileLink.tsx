import type { ReactNode } from 'react'
import { Download, Paperclip } from 'lucide-react'
import { cn } from '@/utils/cn'

interface FileLinkProps {
  href: string
  children: ReactNode
  /**
   * `primary` (default): outlined, button-like link with a download icon — the main file
   * actions on a page (reports, images). `subtle`: plain muted text link with a small
   * paperclip icon — secondary file items (e.g. exam files in "Dados da requisição").
   */
  variant?: 'primary' | 'subtle'
  'aria-label'?: string
  className?: string
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-gray-800'

const VARIANT_CLASSES: Record<NonNullable<FileLinkProps['variant']>, string> = {
  primary:
    'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold border-sky-500 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-400 dark:bg-sky-950 dark:text-sky-300 dark:hover:bg-sky-900',
  subtle:
    'inline-flex items-center gap-1.5 rounded-sm text-sm text-gray-600 hover:text-sky-700 hover:underline dark:text-gray-400 dark:hover:text-sky-300',
}

export default function FileLink({
  href,
  children,
  variant = 'primary',
  className,
  ...props
}: FileLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      data-variant={variant}
      className={cn(VARIANT_CLASSES[variant], FOCUS_RING, className)}
      {...props}
    >
      {variant === 'primary' ? (
        <Download size={16} aria-hidden="true" className="shrink-0" />
      ) : (
        <Paperclip size={14} aria-hidden="true" className="shrink-0 text-gray-400" />
      )}
      {children}
    </a>
  )
}
