import { useId, type TextareaHTMLAttributes } from 'react'
import { cn } from '../../lib/utils'
import { describedBy, errorClasses, fieldBaseClasses, labelClasses } from './fieldClasses'

export interface TextareaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  id?: string
  label: string
  error?: string
  hint?: string
  containerClassName?: string
  hideLabel?: boolean
}

export function Textarea({
  id,
  label,
  error,
  hint,
  containerClassName,
  hideLabel = false,
  className,
  ...props
}: TextareaProps) {
  const generatedId = useId()
  const textareaId = id ?? generatedId
  const hintId = hint ? `${textareaId}-hint` : undefined
  const errorId = error ? `${textareaId}-error` : undefined

  return (
    <div className={cn('space-y-1.5', containerClassName)}>
      <label htmlFor={textareaId} className={cn(labelClasses, hideLabel && 'sr-only')}>
        {label}
        {props.required ? (
          <span aria-hidden="true" className="ml-0.5 text-clay-600">
            *
          </span>
        ) : null}
      </label>
      <textarea
        id={textareaId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(hintId, errorId)}
        className={cn(
          fieldBaseClasses,
          'min-h-28 resize-y py-3.5 leading-relaxed',
          error && 'border-danger-600',
          className,
        )}
        {...props}
      />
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
