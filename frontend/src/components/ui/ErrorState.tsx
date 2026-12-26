import { CircleAlert, RotateCcw } from 'lucide-react'
import { cn } from '../../lib/utils'
import { Button } from './Button'

interface ErrorStateProps {
  title?: string
  message?: string
  onRetry?: () => void
  retryLabel?: string
  className?: string
  compact?: boolean
}

export function ErrorState({
  title = 'Something went wrong',
  message = 'We could not load this right now. Please try again.',
  onRetry,
  retryLabel = 'Try again',
  className,
  compact = false,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-[2rem] border border-danger-600/15 bg-danger-50/55 px-6 text-center',
        compact ? 'py-8' : 'py-14 sm:py-16',
        className,
      )}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-surface text-danger-600 shadow-card ring-1 ring-danger-600/10">
        <CircleAlert className="size-6" aria-hidden="true" />
      </div>
      <h2 className="font-display text-2xl font-medium tracking-tight text-ink">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-soft">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-6" onClick={onRetry}>
          <RotateCcw className="size-4" aria-hidden="true" />
          {retryLabel}
        </Button>
      ) : null}
    </div>
  )
}
