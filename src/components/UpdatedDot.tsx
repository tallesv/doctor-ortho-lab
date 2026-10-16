import { cn } from '@/utils/cn'

interface UpdatedDotProps {
  /** Quantas novidades não lidas a linha tem; 0 ou ausente não renderiza nada. */
  count?: number
  className?: string
}

/**
 * Bolinha de "teve atualização", usada nas linhas da tabela de OS. Segue o
 * mesmo critério do sininho: conta notificações não lidas daquela OS.
 *
 * A animação é motion-safe — quem pediu menos movimento no sistema vê a
 * bolinha parada, que continua cumprindo o papel de marcar a linha.
 */
export default function UpdatedDot({ count = 0, className }: UpdatedDotProps) {
  if (count <= 0) return null

  const label = count === 1 ? '1 atualização recente' : `${count} atualizações recentes`

  return (
    <span
      role="status"
      aria-label={label}
      title={label}
      className={cn('relative inline-flex h-2.5 w-2.5 shrink-0', className)}
    >
      <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 motion-safe:animate-ping" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500" />
    </span>
  )
}
