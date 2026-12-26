import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'
import { ApiError, isApiError, normalizeApiError } from './errors'

function axiosErrorWithResponse(status: number, data: unknown): AxiosError {
  const error = new AxiosError('Request failed', 'ERR_BAD_REQUEST')
  error.response = {
    status,
    statusText: 'Error',
    data,
    headers: {},
    config: { headers: new AxiosHeaders() },
  }
  return error
}

describe('normalizeApiError', () => {
  it('returns the same ApiError when given one', () => {
    const original = new ApiError('Nope', { status: 409, code: 'conflict' })
    expect(normalizeApiError(original)).toBe(original)
    expect(isApiError(original)).toBe(true)
    expect(isApiError(new Error('x'))).toBe(false)
  })

  it('maps a structured API response to an ApiError', () => {
    const error = normalizeApiError(
      axiosErrorWithResponse(422, {
        message: 'The given data was invalid.',
        code: 'validation_failed',
        errors: {
          email: ['The email has already been taken.', 42],
          password: 'Too short',
          empty: [],
          ignored: { nested: true },
        },
      }),
    )

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(422)
    expect(error.code).toBe('validation_failed')
    expect(error.message).toBe('The given data was invalid.')
    expect(error.firstError('email')).toBe('The email has already been taken.')
    expect(error.firstError('password')).toBe('Too short')
    expect(error.firstError('missing')).toBeUndefined()
    expect(error.fieldErrors).toEqual({
      email: ['The email has already been taken.'],
      password: ['Too short'],
    })
    expect(error.messagesFor(['email', 'password', 'missing'])).toEqual([
      'The email has already been taken.',
      'Too short',
    ])
    expect(error.isNetworkError).toBe(false)
  })

  it('falls back to sensible codes and messages for bare responses', () => {
    expect(normalizeApiError(axiosErrorWithResponse(401, ''))).toMatchObject({
      status: 401,
      code: 'unauthenticated',
      message: 'Your session has ended. Please sign in to continue.',
    })
    expect(normalizeApiError(axiosErrorWithResponse(403, { message: ' ' }))).toMatchObject({
      status: 403,
      code: 'forbidden',
    })
    expect(normalizeApiError(axiosErrorWithResponse(404, null))).toMatchObject({
      status: 404,
      code: 'not_found',
    })
    expect(normalizeApiError(axiosErrorWithResponse(409, []))).toMatchObject({
      status: 409,
      code: 'conflict',
    })
    expect(normalizeApiError(axiosErrorWithResponse(419, {}))).toMatchObject({
      status: 419,
      code: 'csrf_token_mismatch',
    })
    expect(normalizeApiError(axiosErrorWithResponse(422, { message: '' }))).toMatchObject({
      status: 422,
      code: 'validation_failed',
      message: 'Please check the highlighted fields and try again.',
    })
    expect(normalizeApiError(axiosErrorWithResponse(429, {}))).toMatchObject({
      status: 429,
      code: 'too_many_requests',
    })
    expect(normalizeApiError(axiosErrorWithResponse(503, {}))).toMatchObject({
      status: 503,
      code: 'server_error',
      message: 'Something went wrong on our side. Please try again.',
    })
  })

  it('normalizes network and timeout failures', () => {
    const network = new AxiosError('Network Error', 'ERR_NETWORK')
    const normalized = normalizeApiError(network)

    expect(normalized.status).toBeNull()
    expect(normalized.code).toBe('network_error')
    expect(normalized.isNetworkError).toBe(true)
    expect(normalized.message).toContain('could not reach Veyra')

    const timeout = normalizeApiError(new AxiosError('timeout', 'ECONNABORTED'))
    expect(timeout.code).toBe('timeout')
    expect(timeout.isNetworkError).toBe(true)
    expect(timeout.message).toContain('took too long')
  })

  it('normalizes unknown thrown values', () => {
    const error = normalizeApiError('boom')
    expect(error.code).toBe('unknown_error')
    expect(error.status).toBeNull()
    expect(error.message).toBe('Something unexpected happened. Please try again.')
  })
})
