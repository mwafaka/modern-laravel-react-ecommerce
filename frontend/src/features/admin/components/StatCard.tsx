import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '../../../lib/utils'

type StatTone = 'default' | 'accent' | 'warning' | 'danger'

interface StatCardProps {
  label: string
  value: string
  hint?: string
  icon: LucideIcon
  tone?: StatTone
  to?: string
  className?: string
}

const TONE_STYLES: Record<StatTone, string> = {
  default: 'bg-slate-100 text-slate-600',
  accent: 'bg-accent-50 text-accent-700',
  warning: 'bg-amber-50 text-amber-800',
  danger: 'bg-danger-50 text-danger-700',
}

const CARD_CLASSES =
  'block h-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors'

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
  to,
  className,
}: StatCardProps) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</p>
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-xl',
            TONE_STYLES[tone],
          )}
        >
          <Icon className="size-4.5" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2.5 text-2xl font-bold tracking-tight text-ink tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs leading-relaxed text-slate-500">{hint}</p> : null}
    </>
  )

  if (to) {
    return (
      <Link
        to={to}
        className={cn(CARD_CLASSES, 'hover:border-accent-600/40 hover:shadow-md', className)}
      >
        {content}
      </Link>
    )
  }

  return <div className={cn(CARD_CLASSES, className)}>{content}</div>
}
