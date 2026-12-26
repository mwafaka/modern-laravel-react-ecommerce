export type ButtonVariant =
  'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'danger-outline'

export type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonClassOptions {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  className?: string
}

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-full font-semibold tracking-[-0.005em] whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-out active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 disabled:pointer-events-none disabled:opacity-55 motion-reduce:transform-none'

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent-600 text-white shadow-[0_14px_28px_-18px_rgba(23,70,55,0.9)] hover:bg-accent-700 active:bg-accent-900',
  secondary: 'bg-ink text-canvas hover:bg-ink-soft active:bg-ink',
  outline:
    'border border-line-strong/80 bg-surface text-ink shadow-[0_1px_0_rgba(27,25,22,0.02)] hover:border-ink/35 hover:bg-canvas active:bg-sand/70',
  ghost: 'text-ink hover:bg-sand/80 active:bg-sand',
  danger:
    'bg-danger-600 text-white shadow-[0_14px_28px_-18px_rgba(180,35,24,0.75)] hover:bg-danger-700 active:bg-danger-700',
  'danger-outline':
    'border border-danger-600/25 bg-surface text-danger-700 hover:border-danger-600/45 hover:bg-danger-50 active:bg-danger-100',
}

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-11 px-4 text-sm',
  md: 'h-12 px-6 text-sm',
  lg: 'h-13 px-7 text-[0.95rem]',
}

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className,
}: ButtonClassOptions = {}): string {
  return [BASE, VARIANTS[variant], SIZES[size], fullWidth ? 'w-full' : '', className ?? '']
    .filter(Boolean)
    .join(' ')
}
