import { useId } from 'react'
import { cn } from '../../../lib/utils'

interface AdminSwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  description?: string
  disabled?: boolean
  className?: string
}

export function AdminSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className,
}: AdminSwitchProps) {
  const labelId = useId()
  const descriptionId = useId()

  return (
    <div
      className={cn(
        'flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4',
        disabled && 'opacity-60',
        className,
      )}
    >
      <div className="min-w-0">
        <p id={labelId} className="text-sm font-semibold text-ink">
          {label}
        </p>
        {description ? (
          <p id={descriptionId} className="mt-1 text-xs leading-relaxed text-slate-500">
            {description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description ? descriptionId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 disabled:cursor-not-allowed',
          checked ? 'bg-accent-600' : 'bg-slate-300',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'inline-block size-5 rounded-full bg-white shadow-sm transition-transform',
            checked ? 'translate-x-5.5' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  )
}
