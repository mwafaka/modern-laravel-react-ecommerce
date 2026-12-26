import { normalizeApiError } from '../../lib/errors'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../lib/query-keys'
import type { Cart } from '../../lib/types'
import { addCartItem, fetchCart, removeCartItem, updateCartItem } from './api'

export function useCart(enabled = true) {
  return useQuery({
    queryKey: queryKeys.cart,
    queryFn: fetchCart,
    enabled,
    staleTime: 15_000,
  })
}

export function useAddToCart() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ productId, quantity }: { productId: number; quantity: number }) =>
      addCartItem(productId, quantity),
    onSuccess: (cart: Cart) => {
      queryClient.setQueryData(queryKeys.cart, cart)
    },
  })
}

export interface UpdateCartItemVariables {
  itemId: number
  quantity: number
}

export function useUpdateCartItem() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ itemId, quantity }: UpdateCartItemVariables) => updateCartItem(itemId, quantity),
    onSuccess: (cart: Cart) => {
      queryClient.setQueryData(queryKeys.cart, cart)
    },
    onError: (error: unknown) => {
      const normalized = normalizeApiError(error)
      if (normalized.status === 409 || normalized.status === 404) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.cart })
      }
    },
  })
}

export function useRemoveCartItem() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (itemId: number) => removeCartItem(itemId),
    onSuccess: (cart: Cart) => {
      queryClient.setQueryData(queryKeys.cart, cart)
    },
    onError: (error: unknown) => {
      const normalized = normalizeApiError(error)
      if (normalized.status === 404) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.cart })
      }
    },
  })
}
