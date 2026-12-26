import { ensureCsrfCookie, http } from '../../lib/http'
import type { ApiEnvelope, Cart } from '../../lib/types'

export async function fetchCart(): Promise<Cart> {
  const response = await http.get<ApiEnvelope<Cart>>('/cart')
  return response.data.data
}

export async function addCartItem(productId: number, quantity: number): Promise<Cart> {
  await ensureCsrfCookie()
  const response = await http.post<ApiEnvelope<Cart>>('/cart/items', {
    product_id: productId,
    quantity,
  })
  return response.data.data
}

export async function updateCartItem(itemId: number, quantity: number): Promise<Cart> {
  await ensureCsrfCookie()
  const response = await http.patch<ApiEnvelope<Cart>>(`/cart/items/${itemId}`, { quantity })
  return response.data.data
}

export async function removeCartItem(itemId: number): Promise<Cart> {
  await ensureCsrfCookie()
  const response = await http.delete<ApiEnvelope<Cart>>(`/cart/items/${itemId}`)
  return response.data.data
}
