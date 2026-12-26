import { formatMoney } from '../../lib/format'
import { cn } from '../../lib/utils'

interface PriceTagProps {
  priceCents: number
  compareAtPriceCents?: number | null
  currency?: string
  size?: 'sm' | 'md' | 'lg'
  showDiscount?: boolean
  className?: string
}

const SIZE_CLASSES = {
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-2xl sm:text-3xl',
} as const

export function PriceTag({
  priceCents,
  compareAtPriceCents = null,
  currency = 'USD',
  size = 'md',
  showDiscount = false,
  className,
}: PriceTagProps) {
  const hasDiscount = compareAtPriceCents !== null && compareAtPriceCents > priceCents
  const discountPercentage = hasDiscount
    ? Math.round(((compareAtPriceCents - priceCents) / compareAtPriceCents) * 100)
    : null

  return (
    <span className={cn('inline-flex flex-wrap items-baseline gap-x-2 gap-y-1', className)}>
      <span className={cn('font-semibold tracking-tight text-ink', SIZE_CLASSES[size])}>
        {formatMoney(priceCents, currency)}
      </span>
      {hasDiscount ? (
        <span className="inline-flex items-baseline gap-1">
          <span className="sr-only">Original price</span>
          <del className="text-sm text-muted">{formatMoney(compareAtPriceCents, currency)}</del>
        </span>
      ) : null}
      {showDiscount && discountPercentage !== null ? (
        <span className="rounded-full bg-clay-50 px-2 py-0.5 text-[0.68rem] font-bold tracking-wide text-clay-700 uppercase">
          Save {discountPercentage}%
        </span>
      ) : null}
    </span>
  )
}
