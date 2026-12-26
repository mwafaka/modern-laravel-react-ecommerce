import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Input } from '../../../components/ui/Input'

interface AdminSearchInputProps {
  label: string
  value: string
  onDebouncedChange: (value: string) => void
  placeholder?: string
  className?: string
  delayMs?: number
}

/**
 * Debounced search field whose source of truth is the URL query string.
 * Local typing stays responsive without losing focus when the URL catches up.
 */
export function AdminSearchInput({
  label,
  value,
  onDebouncedChange,
  placeholder,
  className,
  delayMs = 350,
}: AdminSearchInputProps) {
  const [draft, setDraft] = useState(value)
  const [syncedValue, setSyncedValue] = useState(value)
  const timerRef = useRef<number | null>(null)
  const callbackRef = useRef(onDebouncedChange)

  if (value !== syncedValue) {
    setSyncedValue(value)
    setDraft(value)
  }

  useEffect(() => {
    callbackRef.current = onDebouncedChange
  }, [onDebouncedChange])

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [value])

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const handleChange = (next: string) => {
    setDraft(next)

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
    }

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      callbackRef.current(next.trim())
    }, delayMs)
  }

  const clear = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setDraft('')
    callbackRef.current('')
  }

  return (
    <Input
      label={label}
      type="search"
      placeholder={placeholder}
      autoComplete="off"
      maxLength={100}
      value={draft}
      onChange={(event) => handleChange(event.target.value)}
      className={className}
      trailing={
        draft ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={clear}
            className="inline-flex size-9 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : (
          <Search className="mr-2 size-4 text-slate-400" aria-hidden="true" />
        )
      }
    />
  )
}
