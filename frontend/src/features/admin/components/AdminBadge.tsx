import { cn } from '../../../lib/utils'

interface ActiveStatusBadgeProps {
  active: boolean
  className?: string
}

export function ActiveStatusBadge({ active, className }: ActiveStatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        active
          ? 'bg-accent-50 text-accent-900 ring-accent-600/25'
          : 'bg-slate-100 text-slate-600 ring-slate-500/20',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn('size-1.5 rounded-full', active ? 'bg-accent-600' : 'bg-slate-400')}
      />
      {active ? 'Active' : 'Inactive'}
    </span>
  )
}

interface StockStatusBadgeProps {
  quantity: number
  threshold?: number
  className?: string
}

export function StockStatusBadge({ quantity, threshold = 5, className }: StockStatusBadgeProps) {
  const label = quantity <= 0 ? 'Out of stock' : quantity <= threshold ? 'Low stock' : 'In stock'
  const tone =
    quantity <= 0
      ? 'bg-danger-50 text-danger-700 ring-danger-600/20'
      : quantity <= threshold
        ? 'bg-amber-50 text-amber-900 ring-amber-700/20'
        : 'bg-accent-50 text-accent-900 ring-accent-600/20'

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        tone,
        className,
      )}
    >
      {label}
    </span>
  )
}

interface FeaturedBadgeProps {
  className?: string
}

export function FeaturedBadge({ className }: FeaturedBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full bg-clay-50 px-2.5 py-1 text-xs font-semibold text-clay-700 ring-1 ring-clay-600/20 ring-inset',
        className,
      )}
    >
      Featured
    </span>
  )
}
