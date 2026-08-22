import { cn } from '@/utils/cn'
import logo from '@/assets/LogoDrOrtho.png'

interface WordmarkProps {
  /** `sm` for the navbar, `lg` for the auth card and loading screen. */
  size?: 'sm' | 'lg'
  /** Extra classes for the outer container (layout only, e.g. `flex-col`). */
  className?: string
}

const SIZES = { sm: 'h-8', lg: 'h-12' } as const

/** Doctor Ortho brand lockup: the real logo image, sized by height. */
export default function Wordmark({ size = 'sm', className }: WordmarkProps) {
  return (
    <div className={cn('flex items-center', className)}>
      <img
        src={logo}
        alt="Doctor Ortho"
        width={811}
        height={308}
        className={cn('w-auto', SIZES[size])}
      />
    </div>
  )
}
