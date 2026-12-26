import { http } from '../../lib/http'
import type { ApiEnvelope, PaginatedResponse, Product, ProductFilters } from '../../lib/types'

export async function fetchProducts(filters: ProductFilters): Promise<PaginatedResponse<Product>> {
  const response = await http.get<PaginatedResponse<Product>>('/products', {
    params: filters,
  })
  return response.data
}

export async function fetchProduct(slug: string): Promise<Product> {
  const response = await http.get<ApiEnvelope<Product>>(`/products/${encodeURIComponent(slug)}`)
  return response.data.data
}
