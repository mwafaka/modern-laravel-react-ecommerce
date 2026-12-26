import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: ReactNode
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'relative isolate flex flex-col items-center justify-center overflow-hidden rounded-[2rem] border border-dashed border-line-strong/70 bg-surface/75 px-6 py-14 text-center sm:py-20',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="paper-dots pointer-events-none absolute inset-0 -z-10 opacity-50"
      />
      {icon ? (
        <div
          aria-hidden="true"
          className="mb-6 flex size-16 items-center justify-center rounded-full bg-sand/85 text-accent-700 ring-1 ring-line"
        >
          {icon}
        </div>
      ) : null}
      <h2 className="font-display text-[1.7rem] leading-tight font-medium tracking-tight text-ink text-balance sm:text-[2rem]">
        {title}
      </h2>
      {description ? (
        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted sm:text-[0.95rem]">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-7">{action}</div> : null}
    </div>
  )
}
