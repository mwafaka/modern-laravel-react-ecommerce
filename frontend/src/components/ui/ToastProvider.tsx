import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../../lib/utils'
import { ToastContext, type ToastInput, type ToastTone } from './toastContext'

interface ToastItem {
  id: number
  message: string
  tone: ToastTone
  title?: string
}

const TONE_STYLES: Record<ToastTone, string> = {
  success: 'border-accent-600/20 bg-surface text-ink',
  error: 'border-danger-600/25 bg-surface text-ink',
  info: 'border-line bg-surface text-ink',
}

const TONE_ICONS = {
  success: { Icon: CircleCheck, className: 'text-accent-600' },
  error: { Icon: CircleAlert, className: 'text-danger-600' },
  info: { Icon: Info, className: 'text-muted' },
} satisfies Record<ToastTone, { Icon: typeof CircleCheck; className: string }>

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(1)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  useEffect(() => {
    const activeTimers = timers.current
    return () => {
      activeTimers.forEach((timer) => clearTimeout(timer))
      activeTimers.clear()
    }
  }, [])

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const notify = useCallback(
    ({ message, tone = 'info', title }: ToastInput) => {
      const id = nextId.current++
      setToasts((current) => [...current.slice(-2), { id, message, tone, title }])
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), 5_000),
      )
    },
    [dismiss],
  )

  const value = useMemo(() => ({ notify }), [notify])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div
          role="region"
          aria-label="Notifications"
          className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
        >
          {toasts.map((toast) => {
            const { Icon, className } = TONE_ICONS[toast.tone]
            return (
              <div
                key={toast.id}
                role={toast.tone === 'error' ? 'alert' : 'status'}
                className={cn(
                  'animate-dialog pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 shadow-[0_18px_45px_-20px_rgba(23,22,20,0.45)]',
                  TONE_STYLES[toast.tone],
                )}
              >
                <Icon className={cn('mt-0.5 size-5 shrink-0', className)} aria-hidden="true" />
                <div className="min-w-0 flex-1 text-sm">
                  {toast.title ? <p className="font-semibold">{toast.title}</p> : null}
                  <p className={cn(toast.title && 'mt-0.5', 'leading-relaxed text-ink-soft')}>
                    {toast.message}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => dismiss(toast.id)}
                  className="-mt-1 -mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-sand hover:text-ink"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            )
          })}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}
