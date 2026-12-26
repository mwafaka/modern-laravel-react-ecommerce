export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ')
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export function firstName(name: string): string {
  const [first] = name.trim().split(/\s+/)
  return first && first.length > 0 ? first : name
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : ''
  return `${first}${last}`.toUpperCase() || 'V'
}

const BLOCKED_REDIRECT_PATHS = ['/login', '/register']

/**
 * Only allow same-origin, in-app redirect targets. Anything suspicious falls
 * back to the provided default so `?redirect=` cannot become an open redirect.
 */
export function safeRedirect(value: string | null | undefined, fallback = '/'): string {
  if (!value) {
    return fallback
  }

  const candidate = value.trim()

  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('\\')) {
    return fallback
  }

  for (let index = 0; index < candidate.length; index++) {
    if (candidate.charCodeAt(index) <= 0x1f) {
      return fallback
    }
  }

  try {
    const url = new URL(candidate, 'http://veyra.local')

    if (url.origin !== 'http://veyra.local') {
      return fallback
    }

    if (BLOCKED_REDIRECT_PATHS.some((path) => url.pathname === path)) {
      return fallback
    }

    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return fallback
  }
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural
}

/**
 * Jump to the top without triggering the app's smooth scroll animation. Route
 * changes and pagination should feel immediate, not glide down the old page.
 */
export function scrollToTop(): void {
  const root = document.documentElement
  const previousBehavior = root.style.scrollBehavior
  root.style.scrollBehavior = 'auto'
  root.scrollTop = 0
  document.body.scrollTop = 0
  root.style.scrollBehavior = previousBehavior
}
