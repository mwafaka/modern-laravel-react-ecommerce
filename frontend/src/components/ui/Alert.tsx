import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'

export type AlertTone = 'error' | 'warning' | 'success' | 'info'

interface AlertProps {
  tone?: AlertTone
  title?: ReactNode
  children?: ReactNode
  className?: string
  action?: ReactNode
}

const TONE_STYLES: Record<AlertTone, string> = {
  error: 'border-danger-600/20 bg-danger-50/85 text-danger-700',
  warning: 'border-amber-700/20 bg-amber-50/85 text-amber-900',
  success: 'border-accent-600/20 bg-accent-50/85 text-accent-900',
  info: 'border-line-strong/60 bg-surface text-ink-soft',
}

const TONE_ICONS = {
  error: CircleAlert,
  warning: TriangleAlert,
  success: CircleCheck,
  info: Info,
} satisfies Record<AlertTone, typeof CircleAlert>

export function Alert({ tone = 'error', title, children, className, action }: AlertProps) {
  const Icon = TONE_ICONS[tone]
  const assertive = tone === 'error' || tone === 'warning'

  return (
    <div
      role={assertive ? 'alert' : 'status'}
      className={cn(
        'flex gap-3 rounded-[1.25rem] border px-4 py-3.5 text-sm shadow-[0_1px_0_rgba(27,25,22,0.02)]',
        TONE_STYLES[tone],
        className,
      )}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold tracking-[-0.005em]">{title}</p> : null}
        {children ? (
          <div className={cn(Boolean(title) && 'mt-1', 'leading-relaxed')}>{children}</div>
        ) : null}
      </div>
      {action ? <div className="shrink-0 self-center">{action}</div> : null}
    </div>
  )
}
