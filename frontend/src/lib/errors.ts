import axios from 'axios'

export interface ApiErrorParams {
  status: number | null
  code: string
  fieldErrors?: Record<string, string[]>
}

/**
 * Normalized error thrown by every API call. UI code can branch on `code`
 * or `status` without knowing anything about Axios.
 */
export class ApiError extends Error {
  readonly status: number | null
  readonly code: string
  readonly fieldErrors: Record<string, string[]>

  constructor(message: string, { status, code, fieldErrors = {} }: ApiErrorParams) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }

  get isNetworkError(): boolean {
    return this.status === null
  }

  firstError(field: string): string | undefined {
    return this.fieldErrors[field]?.[0]
  }

  messagesFor(fields: string[]): string[] {
    return fields.flatMap((field) => this.fieldErrors[field] ?? [])
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseFieldErrors(value: unknown): Record<string, string[]> {
  if (!isRecord(value)) {
    return {}
  }

  const parsed: Record<string, string[]> = {}

  for (const [field, messages] of Object.entries(value)) {
    if (Array.isArray(messages)) {
      const strings = messages.filter((message): message is string => typeof message === 'string')
      if (strings.length > 0) {
        parsed[field] = strings
      }
    } else if (typeof messages === 'string') {
      parsed[field] = [messages]
    }
  }

  return parsed
}

function fallbackCode(status: number): string {
  switch (status) {
    case 401:
      return 'unauthenticated'
    case 403:
      return 'forbidden'
    case 404:
      return 'not_found'
    case 409:
      return 'conflict'
    case 419:
      return 'csrf_token_mismatch'
    case 422:
      return 'validation_failed'
    case 429:
      return 'too_many_requests'
    default:
      return status >= 500 ? 'server_error' : 'request_failed'
  }
}

function fallbackMessage(status: number): string {
  switch (status) {
    case 401:
      return 'Your session has ended. Please sign in to continue.'
    case 403:
      return 'You do not have permission to do that.'
    case 404:
      return 'We could not find what you were looking for.'
    case 419:
      return 'Your session expired while submitting. Please try again.'
    case 422:
      return 'Please check the highlighted fields and try again.'
    case 429:
      return 'Too many attempts. Please wait a moment and try again.'
    default:
      return status >= 500
        ? 'Something went wrong on our side. Please try again.'
        : 'That action could not be completed. Please try again.'
  }
}

/**
 * Convert anything thrown by Axios or app code into an ApiError with a
 * user-safe message, a stable code, and optional field errors.
 */
export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error
  }

  if (axios.isAxiosError(error)) {
    const response = error.response

    if (response) {
      const data: unknown = response.data
      const payload = isRecord(data) ? data : {}
      const message =
        typeof payload.message === 'string' && payload.message.trim() !== ''
          ? payload.message
          : fallbackMessage(response.status)
      const code =
        typeof payload.code === 'string' && payload.code.trim() !== ''
          ? payload.code
          : fallbackCode(response.status)

      return new ApiError(message, {
        status: response.status,
        code,
        fieldErrors: parseFieldErrors(payload.errors),
      })
    }

    const timedOut = error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT'

    return new ApiError(
      timedOut
        ? 'The request took too long. Check your connection and try again.'
        : 'We could not reach Veyra. Check your connection and try again.',
      { status: null, code: timedOut ? 'timeout' : 'network_error' },
    )
  }

  return new ApiError('Something unexpected happened. Please try again.', {
    status: null,
    code: 'unknown_error',
  })
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}
