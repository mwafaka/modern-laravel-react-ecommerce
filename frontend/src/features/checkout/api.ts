import { ensureCsrfCookie, http } from '../../lib/http'
import type { ApiEnvelope, CheckoutPayload, OrderDetail } from '../../lib/types'

export async function placeOrderRequest(payload: CheckoutPayload): Promise<OrderDetail> {
  await ensureCsrfCookie()
  const response = await http.post<ApiEnvelope<OrderDetail>>('/checkout', payload)
  return response.data.data
}
