import { ChevronDown } from 'lucide-react'
import { useId, type ReactNode, type SelectHTMLAttributes } from 'react'
import { cn } from '../../lib/utils'
import { describedBy, errorClasses, fieldBaseClasses, labelClasses } from './fieldClasses'

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  id?: string
  label: string
  error?: string
  hint?: string
  containerClassName?: string
  hideLabel?: boolean
  children: ReactNode
}

export function Select({
  id,
  label,
  error,
  hint,
  containerClassName,
  hideLabel = false,
  className,
  children,
  ...props
}: SelectProps) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const hintId = hint ? `${selectId}-hint` : undefined
  const errorId = error ? `${selectId}-error` : undefined

  return (
    <div className={cn('space-y-1.5', containerClassName)}>
      <label htmlFor={selectId} className={cn(labelClasses, hideLabel && 'sr-only')}>
        {label}
        {props.required ? (
          <span aria-hidden="true" className="ml-0.5 text-clay-600">
            *
          </span>
        ) : null}
      </label>
      <div className="relative">
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(hintId, errorId)}
          className={cn(
            fieldBaseClasses,
            'h-12 cursor-pointer appearance-none pr-11',
            error && 'border-danger-600',
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted"
        />
      </div>
      {hint && !error ? (
        <p id={hintId} className="text-xs leading-relaxed text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className={errorClasses}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
