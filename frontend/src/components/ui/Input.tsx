import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '../../lib/utils'
import { describedBy, errorClasses, fieldBaseClasses, labelClasses } from './fieldClasses'

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  id?: string
  label: string
  error?: string
  hint?: string
  containerClassName?: string
  hideLabel?: boolean
  trailing?: ReactNode
}

export function Input({
  id,
  label,
  error,
  hint,
  containerClassName,
  hideLabel = false,
  trailing,
  className,
  ...props
}: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const hintId = hint ? `${inputId}-hint` : undefined
  const errorId = error ? `${inputId}-error` : undefined

  return (
    <div className={cn('space-y-1.5', containerClassName)}>
      <label htmlFor={inputId} className={cn(labelClasses, hideLabel && 'sr-only')}>
        {label}
        {props.required ? (
          <span aria-hidden="true" className="ml-0.5 text-clay-600">
            *
          </span>
        ) : null}
      </label>
      <div className={cn('relative', Boolean(trailing) && 'flex items-center')}>
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(hintId, errorId)}
          className={cn(
            fieldBaseClasses,
            'h-12',
            error && 'border-danger-600',
            trailing ? 'pr-13' : undefined,
            className,
          )}
          {...props}
        />
        {trailing ? <span className="absolute right-1.5 flex items-center">{trailing}</span> : null}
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
