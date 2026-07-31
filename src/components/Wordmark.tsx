import { cn } from '@/utils/cn'

interface WordmarkProps {
  /** `sm` for the navbar (32px badge), `lg` for the auth card (48px badge). */
  size?: 'sm' | 'lg'
  /** Extra classes for the outer container (layout only, e.g. `flex-col`). */
  className?: string
}

const SIZES = {
  sm: { badge: 'h-8 w-8 rounded-lg text-sm', text: 'text-lg' },
  lg: { badge: 'h-12 w-12 rounded-xl text-lg', text: 'text-xl' },
} as const

/**
 * Doctor Ortho brand lockup: gradient "D" badge + two-tone wordmark.
 * Colors come from the `@theme` tokens in src/index.css
 * (`--color-wordmark-doctor` / `--color-wordmark-ortho`). The badge keeps an
 * inline gradient because Tailwind has no utility for a token-driven
 * `linear-gradient(45deg, ...)`.
 */
export default function Wordmark({ size = 'sm', className }: WordmarkProps) {
  const { badge, text } = SIZES[size]

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div
        className={cn('flex items-center justify-center font-bold text-white', badge)}
        style={{ background: 'linear-gradient(45deg, #123fcb 0%, #00b7f2 100%)' }}
        aria-hidden="true"
      >
        D
      </div>
      <span className={cn('font-semibold', text)}>
        <span className="text-wordmark-doctor">Doctor</span>
        <span className="text-wordmark-ortho">Ortho</span>
      </span>
    </div>
  )
}
