import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/utils'

interface PaginationProps {
  page: number
  lastPage: number
  onPageChange: (page: number) => void
  className?: string
  ariaLabel?: string
}

type PageItem = number | 'ellipsis-start' | 'ellipsis-end'

function buildPageItems(page: number, lastPage: number): PageItem[] {
  if (lastPage <= 7) {
    return Array.from({ length: lastPage }, (_, index) => index + 1)
  }

  const items: PageItem[] = [1]
  const start = Math.max(2, page - 1)
  const end = Math.min(lastPage - 1, page + 1)

  if (start > 2) {
    items.push('ellipsis-start')
  }

  for (let value = start; value <= end; value++) {
    items.push(value)
  }

  if (end < lastPage - 1) {
    items.push('ellipsis-end')
  }

  items.push(lastPage)
  return items
}

const navButtonClasses =
  'inline-flex size-11 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-[background-color,border-color,color,transform] duration-150 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 disabled:pointer-events-none disabled:opacity-35'

export function Pagination({
  page,
  lastPage,
  onPageChange,
  className,
  ariaLabel = 'Pagination',
}: PaginationProps) {
  if (lastPage <= 1) {
    return null
  }

  const current = Math.min(Math.max(page, 1), lastPage)
  const items = buildPageItems(current, lastPage)

  return (
    <nav
      aria-label={ariaLabel}
      className={cn('flex items-center justify-center gap-1.5', className)}
    >
      <button
        type="button"
        aria-label="Previous page"
        className={cn(
          navButtonClasses,
          'border border-line-strong/70 bg-surface text-ink hover:border-ink/30 hover:bg-canvas',
        )}
        disabled={current <= 1}
        onClick={() => onPageChange(current - 1)}
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>

      {items.map((item) =>
        typeof item === 'number' ? (
          <button
            key={item}
            type="button"
            aria-label={`Page ${item}`}
            aria-current={item === current ? 'page' : undefined}
            className={cn(
              navButtonClasses,
              item === current
                ? 'bg-accent-600 text-white shadow-[0_12px_22px_-14px_rgba(23,70,55,0.85)]'
                : 'border border-transparent text-ink-soft hover:bg-sand/80 hover:text-ink',
            )}
            onClick={() => onPageChange(item)}
          >
            {item}
          </button>
        ) : (
          <span key={item} aria-hidden="true" className="px-1 text-muted">
            …
          </span>
        ),
      )}

      <button
        type="button"
        aria-label="Next page"
        className={cn(
          navButtonClasses,
          'border border-line-strong/70 bg-surface text-ink hover:border-ink/30 hover:bg-canvas',
        )}
        disabled={current >= lastPage}
        onClick={() => onPageChange(current + 1)}
      >
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  )
}
