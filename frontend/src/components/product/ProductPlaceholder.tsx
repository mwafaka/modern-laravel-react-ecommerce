import { cn } from '../../lib/utils'
import { getCategoryVisual } from './categoryVisuals'

interface ProductPlaceholderProps {
  categorySlug?: string | null
  categoryName?: string | null
  className?: string
  compact?: boolean
}

export function ProductPlaceholder({
  categorySlug,
  categoryName,
  className,
  compact = false,
}: ProductPlaceholderProps) {
  const { Icon, gradient, iconColor } = getCategoryVisual(categorySlug)

  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative isolate flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br',
        gradient,
        className,
      )}
    >
      <div className="absolute -top-10 -right-8 size-36 rounded-full bg-white/30 blur-2xl" />
      <div className="absolute -bottom-12 -left-8 size-40 rounded-full bg-white/25 blur-2xl" />
      <div className="absolute inset-3 rounded-[1.15rem] border border-white/35 sm:inset-4 sm:rounded-[1.4rem]" />

      <span className="absolute top-3.5 left-4 font-display text-[0.7rem] tracking-tight text-ink-soft/55 sm:top-4 sm:left-5 sm:text-sm">
        Veyra
      </span>

      <div className={cn('relative flex flex-col items-center gap-3', iconColor)}>
        <span
          className={cn(
            'flex items-center justify-center rounded-full bg-white/55 shadow-sm backdrop-blur-sm',
            compact ? 'size-14 sm:size-16' : 'size-20 sm:size-24',
          )}
        >
          <Icon className={compact ? 'size-7 sm:size-8' : 'size-9 sm:size-11'} strokeWidth={1.35} />
        </span>
        {!compact && categoryName ? (
          <span className="px-4 text-center text-[0.65rem] font-bold tracking-[0.22em] uppercase opacity-80">
            {categoryName}
          </span>
        ) : null}
      </div>

      {compact ? null : (
        <span className="absolute bottom-4 left-5 hidden text-[0.65rem] font-semibold tracking-[0.18em] text-ink-soft/55 uppercase sm:block">
          Considered essentials
        </span>
      )}
    </div>
  )
}
