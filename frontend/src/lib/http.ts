import axios from 'axios'
import { normalizeApiError } from './errors'

/**
 * Shared Axios instance for first-party API requests.
 *
 * The SPA authenticates with Sanctum's HttpOnly session cookie plus the
 * XSRF-TOKEN cookie. Tokens are never stored in JavaScript or localStorage.
 */
export const http = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  withXSRFToken: true,
  timeout: 15_000,
  headers: {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
})

let csrfPromise: Promise<void> | null = null

/**
 * Fetch the CSRF cookie once before the first mutating request. Concurrent
 * callers share the same in-flight promise.
 */
export function ensureCsrfCookie(): Promise<void> {
  if (!csrfPromise) {
    csrfPromise = axios
      .get('/sanctum/csrf-cookie', {
        withCredentials: true,
        headers: { Accept: 'application/json' },
      })
      .then(() => undefined)
      .catch((error: unknown) => {
        csrfPromise = null
        throw normalizeApiError(error)
      })
  }

  return csrfPromise
}

export function resetCsrfCookie(): void {
  csrfPromise = null
}

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const normalized = normalizeApiError(error)

    if (normalized.status === 419) {
      resetCsrfCookie()
    }

    return Promise.reject(normalized)
  },
)
