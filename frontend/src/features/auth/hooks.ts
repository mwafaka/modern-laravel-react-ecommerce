import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { queryKeys } from '../../lib/query-keys'
import type { LoginPayload, RegisterPayload, User } from '../../lib/types'
import { fetchCurrentUser, loginRequest, logoutRequest, registerRequest } from './api'

function clearPrivateCache(queryClient: ReturnType<typeof useQueryClient>): void {
  queryClient.removeQueries({ queryKey: queryKeys.cart })
  queryClient.removeQueries({ queryKey: queryKeys.orders.all })
  queryClient.removeQueries({ queryKey: queryKeys.admin.all })
}

export function useCurrentUser() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: fetchCurrentUser,
    staleTime: 60_000,
    retry: false,
  })
}

export function useLogin() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: LoginPayload) => loginRequest(payload),
    onSuccess: (user: User) => {
      clearPrivateCache(queryClient)
      queryClient.setQueryData(queryKeys.me, user)
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart })
    },
  })
}

export function useRegister() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: RegisterPayload) => registerRequest(payload),
    onSuccess: (user: User) => {
      clearPrivateCache(queryClient)
      queryClient.setQueryData(queryKeys.me, user)
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart })
    },
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return useMutation({
    mutationFn: logoutRequest,
    onSuccess: () => {
      // Navigate synchronously before clearing the session: React Router
      // otherwise commits the urgent "signed out" state while still on a
      // protected page, and its guard bounces the customer to /login.
      void navigate('/', { replace: true, flushSync: true })
      queryClient.setQueryData<User | null>(queryKeys.me, null)
      clearPrivateCache(queryClient)
    },
  })
}
