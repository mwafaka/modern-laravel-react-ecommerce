import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { server } from '../test/server'
import { ensureCsrfCookie, http as api, resetCsrfCookie } from './http'

describe('http client', () => {
  beforeEach(() => {
    resetCsrfCookie()
    sessionStorage.clear()
    localStorage.clear()
  })

  afterEach(() => {
    resetCsrfCookie()
  })

  it('sends API requests to the versioned prefix with cookie credentials', async () => {
    server.use(
      http.get('/api/v1/ping', ({ request }) => {
        expect(request.credentials).toBe('include')
        expect(request.headers.get('x-requested-with')).toBe('XMLHttpRequest')
        return HttpResponse.json({ data: { ok: true } })
      }),
    )

    const response = await api.get<{ data: { ok: boolean } }>('/ping')
    expect(response.data.data.ok).toBe(true)
  })

  it('normalizes API failures into ApiError through the interceptor', async () => {
    server.use(
      http.get('/api/v1/broken', () =>
        HttpResponse.json(
          { message: 'Nope.', code: 'nope', errors: { field: ['Bad value.'] } },
          { status: 422 },
        ),
      ),
    )

    await expect(api.get('/broken')).rejects.toMatchObject({
      name: 'ApiError',
      status: 422,
      code: 'nope',
      message: 'Nope.',
      fieldErrors: { field: ['Bad value.'] },
    })
  })

  it('normalizes network failures with a friendly message', async () => {
    server.use(http.get('/api/v1/offline', () => HttpResponse.error()))

    await expect(api.get('/offline')).rejects.toMatchObject({
      name: 'ApiError',
      status: null,
      code: 'network_error',
      isNetworkError: true,
    })
  })

  it('shares one CSRF bootstrap request between concurrent callers', async () => {
    let calls = 0
    server.use(
      http.get('/sanctum/csrf-cookie', () => {
        calls += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )

    await Promise.all([ensureCsrfCookie(), ensureCsrfCookie()])
    expect(calls).toBe(1)

    await ensureCsrfCookie()
    expect(calls).toBe(1)
  })

  it('resets the CSRF bootstrap after a 419 response', async () => {
    let calls = 0
    server.use(
      http.get('/sanctum/csrf-cookie', () => {
        calls += 1
        return new HttpResponse(null, { status: 204 })
      }),
      http.post('/api/v1/expired', () =>
        HttpResponse.json(
          { message: 'CSRF token mismatch.', code: 'csrf_token_mismatch' },
          { status: 419 },
        ),
      ),
    )

    await ensureCsrfCookie()
    expect(calls).toBe(1)

    await expect(api.post('/expired', {})).rejects.toMatchObject({
      status: 419,
      code: 'csrf_token_mismatch',
    })

    await ensureCsrfCookie()
    expect(calls).toBe(2)
  })

  it('does not persist auth tokens in web storage', async () => {
    // Importing and using the client must never touch localStorage/sessionStorage.
    server.use(http.get('/api/v1/ping', () => HttpResponse.json({ data: { ok: true } })))
    const response = await api.get<{ data: { ok: boolean } }>('/ping')
    expect(response.data.data.ok).toBe(true)

    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })
})
