import { LoaderCircle } from 'lucide-react'
import { cn } from '../../lib/utils'

interface SpinnerProps {
  className?: string
  label?: string
}

export function Spinner({ className, label }: SpinnerProps) {
  return (
    <span className="inline-flex items-center gap-2" role={label ? 'status' : undefined}>
      <LoaderCircle className={cn('size-5 animate-spin', className)} aria-hidden="true" />
      {label ? <span>{label}</span> : null}
    </span>
  )
}
