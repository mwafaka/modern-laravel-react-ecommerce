import { ensureCsrfCookie, http } from '../../lib/http'
import type { ApiEnvelope, OrderDetail, OrderSummary, PaginatedResponse } from '../../lib/types'

export async function fetchOrders(page: number): Promise<PaginatedResponse<OrderSummary>> {
  const response = await http.get<PaginatedResponse<OrderSummary>>('/orders', {
    params: { page, per_page: 10 },
  })
  return response.data
}

export async function fetchOrder(orderId: string): Promise<OrderDetail> {
  const response = await http.get<ApiEnvelope<OrderDetail>>(
    `/orders/${encodeURIComponent(orderId)}`,
  )
  return response.data.data
}

export async function cancelOrderRequest(orderId: string, note?: string): Promise<OrderDetail> {
  await ensureCsrfCookie()
  const response = await http.post<ApiEnvelope<OrderDetail>>(
    `/orders/${encodeURIComponent(orderId)}/cancel`,
    note ? { note } : {},
  )
  return response.data.data
}
