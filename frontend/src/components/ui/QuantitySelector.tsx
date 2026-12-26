import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'
import { cn, clamp } from '../../lib/utils'

interface QuantitySelectorProps {
  value: number
  onChange: (quantity: number) => void
  min?: number
  max?: number
  disabled?: boolean
  label?: string
  id?: string
  className?: string
  size?: 'sm' | 'md'
}

const stepButtonClasses =
  'inline-flex items-center justify-center text-ink-soft transition-colors hover:bg-sand/80 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-600 disabled:cursor-not-allowed disabled:text-muted/40 disabled:hover:bg-transparent'

export function QuantitySelector({
  value,
  onChange,
  min = 1,
  max = 99,
  disabled = false,
  label = 'Quantity',
  id,
  className,
  size = 'md',
}: QuantitySelectorProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const safeMax = Math.max(min, max)
  const safeValue = clamp(value, min, safeMax)
  const height = size === 'sm' ? 'h-10' : 'h-11'
  const width = size === 'sm' ? 'w-10' : 'w-11'

  return (
    <div
      className={cn(
        'inline-flex items-center overflow-hidden rounded-full border border-line-strong/75 bg-surface shadow-[inset_0_1px_2px_rgba(27,25,22,0.04)]',
        height,
        disabled && 'opacity-60',
        className,
      )}
    >
      <button
        type="button"
        aria-label="Decrease quantity"
        className={cn(stepButtonClasses, width, 'h-full')}
        disabled={disabled || safeValue <= min}
        onClick={() => onChange(clamp(safeValue - 1, min, safeMax))}
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <input
        id={inputId}
        type="number"
        inputMode="numeric"
        aria-label={label}
        min={min}
        max={safeMax}
        value={safeValue}
        disabled={disabled}
        onChange={(event) => {
          const parsed = Number.parseInt(event.target.value, 10)
          onChange(Number.isNaN(parsed) ? min : clamp(parsed, min, safeMax))
        }}
        className="h-full w-10 border-x border-line bg-transparent text-center text-sm font-semibold text-ink tabular-nums [appearance:textfield] focus:outline-none focus-visible:bg-accent-50 disabled:cursor-not-allowed [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        aria-label="Increase quantity"
        className={cn(stepButtonClasses, width, 'h-full')}
        disabled={disabled || safeValue >= safeMax}
        onClick={() => onChange(clamp(safeValue + 1, min, safeMax))}
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
