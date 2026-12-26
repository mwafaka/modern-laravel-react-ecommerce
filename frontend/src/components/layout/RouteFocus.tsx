import { useLayoutEffect, useRef } from 'react'
import { useLocation } from 'react-router'

/**
 * Move keyboard and screen-reader focus to the main landmark after
 * client-side path changes. The first render is skipped so a direct page
 * load keeps the browser's normal focus position, and open dialogs keep
 * their own focus trap.
 */
export function RouteFocus() {
  const { pathname } = useLocation()
  const previousPathname = useRef(pathname)

  // Layout effect so focus moves in the same commit as the new route's
  // content, before paint, rather than lingering on a removed menu trigger.
  useLayoutEffect(() => {
    if (previousPathname.current === pathname) {
      return
    }

    previousPathname.current = pathname

    if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
      return
    }

    const main = document.getElementById('main-content')

    if (main instanceof HTMLElement) {
      main.focus({ preventScroll: true })
    }
  }, [pathname])

  return null
}
