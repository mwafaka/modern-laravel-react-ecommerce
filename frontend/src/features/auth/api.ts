import { isApiError } from '../../lib/errors'
import { ensureCsrfCookie, http } from '../../lib/http'
import type { ApiEnvelope, LoginPayload, RegisterPayload, User } from '../../lib/types'

export async function fetchCurrentUser(): Promise<User | null> {
  try {
    const response = await http.get<ApiEnvelope<User>>('/auth/me')
    return response.data.data
  } catch (error) {
    if (
      isApiError(error) &&
      (error.status === 401 || (error.status === 403 && error.code === 'account_disabled'))
    ) {
      return null
    }

    throw error
  }
}

export async function loginRequest(payload: LoginPayload): Promise<User> {
  await ensureCsrfCookie()
  const response = await http.post<ApiEnvelope<User>>('/auth/login', payload)
  return response.data.data
}

export async function registerRequest(payload: RegisterPayload): Promise<User> {
  await ensureCsrfCookie()
  const response = await http.post<ApiEnvelope<User>>('/auth/register', payload)
  return response.data.data
}

export async function logoutRequest(): Promise<void> {
  await ensureCsrfCookie()

  try {
    await http.post('/auth/logout')
  } catch (error) {
    // The session is already gone if the API reports an unauthenticated
    // request, so signing out can still be treated as successful locally.
    if (isApiError(error) && error.status === 401) {
      return
    }

    throw error
  }
}
