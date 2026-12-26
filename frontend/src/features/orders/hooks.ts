import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isApiError } from '../../lib/errors'
import { queryKeys } from '../../lib/query-keys'
import type { OrderDetail } from '../../lib/types'
import { cancelOrderRequest, fetchOrder, fetchOrders } from './api'

export function useOrders(page = 1) {
  return useQuery({
    queryKey: queryKeys.orders.list(page),
    queryFn: () => fetchOrders(page),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

export function useOrder(orderId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.orders.detail(orderId ?? ''),
    queryFn: () => fetchOrder(orderId ?? ''),
    enabled: Boolean(orderId),
    staleTime: 30_000,
  })
}

export interface CancelOrderVariables {
  orderId: string
  note?: string
}

export function useCancelOrder() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ orderId, note }: CancelOrderVariables) => cancelOrderRequest(orderId, note),
    onSuccess: (order: OrderDetail) => {
      queryClient.setQueryData(queryKeys.orders.detail(order.id), order)
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all })
    },
    onError: (error: unknown, variables: CancelOrderVariables) => {
      if (isApiError(error) && (error.status === 409 || error.status === 404)) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.orders.detail(variables.orderId),
        })
        void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all })
      }
    },
  })
}
