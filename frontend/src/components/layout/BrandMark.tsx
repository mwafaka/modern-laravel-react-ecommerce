import { Link } from 'react-router'
import { cn } from '../../lib/utils'

interface BrandMarkProps {
  className?: string
  tone?: 'dark' | 'light'
  onClick?: () => void
}

export function BrandMark({ className, tone = 'dark', onClick }: BrandMarkProps) {
  const light = tone === 'light'

  return (
    <Link
      to="/"
      onClick={onClick}
      aria-label="Veyra home"
      className={cn(
        'inline-flex min-h-11 items-center gap-2.5 rounded-full font-display text-2xl font-semibold tracking-tight transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-600',
        light ? 'text-canvas' : 'text-ink',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-8 items-center justify-center rounded-full border',
          light ? 'border-canvas/25' : 'border-ink/15',
        )}
      >
        <span className="size-2 rounded-full bg-clay-600" />
      </span>
      <span>Veyra</span>
    </Link>
  )
}
