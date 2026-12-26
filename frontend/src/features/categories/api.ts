import { http } from '../../lib/http'
import type { ApiEnvelope, Category } from '../../lib/types'

export async function fetchCategories(): Promise<Category[]> {
  const response = await http.get<ApiEnvelope<Category[]>>('/categories')
  return response.data.data
}
