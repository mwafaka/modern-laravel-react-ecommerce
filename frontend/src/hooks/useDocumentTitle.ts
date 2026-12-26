import { useLayoutEffect } from 'react'

export function useDocumentTitle(title?: string): void {
  // Layout effect so the title is committed in the same frame as the page
  // heading (and is immediately readable after navigation in tests).
  useLayoutEffect(() => {
    document.title = title ? `${title} — Veyra` : 'Veyra'
  }, [title])
}
