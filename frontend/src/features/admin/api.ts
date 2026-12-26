import type { AxiosProgressEvent } from 'axios'
import { ensureCsrfCookie, http } from '../../lib/http'
import type {
  AdminCategoryFilters,
  AdminCategoryPayload,
  AdminCustomerFilters,
  AdminOrderFilters,
  AdminProductFilters,
  AdminProductPayload,
  ApiEnvelope,
  Category,
  CustomerDetail,
  CustomerSummary,
  DashboardMetrics,
  OrderDetail,
  OrderSummary,
  PaginatedResponse,
  Product,
  ProductImage,
  UpdateCustomerPayload,
  UpdateOrderStatusPayload,
} from '../../lib/types'

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export async function fetchAdminDashboard(period: number): Promise<DashboardMetrics> {
  const response = await http.get<ApiEnvelope<DashboardMetrics>>('/admin/dashboard', {
    params: { period },
  })
  return response.data.data
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export async function fetchAdminProducts(
  filters: AdminProductFilters,
): Promise<PaginatedResponse<Product>> {
  const response = await http.get<PaginatedResponse<Product>>('/admin/products', {
    params: filters,
  })
  return response.data
}

export async function fetchAdminProduct(id: string | number): Promise<Product> {
  const response = await http.get<ApiEnvelope<Product>>(
    `/admin/products/${encodeURIComponent(String(id))}`,
  )
  return response.data.data
}

export async function createAdminProduct(payload: AdminProductPayload): Promise<Product> {
  await ensureCsrfCookie()
  const response = await http.post<ApiEnvelope<Product>>('/admin/products', payload)
  return response.data.data
}

export async function updateAdminProduct(
  id: string | number,
  payload: AdminProductPayload,
): Promise<Product> {
  await ensureCsrfCookie()
  const response = await http.patch<ApiEnvelope<Product>>(
    `/admin/products/${encodeURIComponent(String(id))}`,
    payload,
  )
  return response.data.data
}

export async function deleteAdminProduct(id: string | number): Promise<void> {
  await ensureCsrfCookie()
  await http.delete(`/admin/products/${encodeURIComponent(String(id))}`)
}

export async function uploadAdminProductImage(
  productId: string | number,
  file: File,
  altText: string,
  onProgress?: (progress: number) => void,
): Promise<ProductImage> {
  await ensureCsrfCookie()

  const formData = new FormData()
  formData.append('image', file)

  const trimmedAlt = altText.trim()
  if (trimmedAlt !== '') {
    formData.append('alt_text', trimmedAlt)
  }

  const response = await http.post<ApiEnvelope<ProductImage>>(
    `/admin/products/${encodeURIComponent(String(productId))}/images`,
    formData,
    {
      onUploadProgress: (event: AxiosProgressEvent) => {
        const total = event.total

        if (typeof total === 'number' && total > 0 && typeof event.loaded === 'number') {
          onProgress?.(Math.min(100, Math.round((event.loaded / total) * 100)))
        }
      },
    },
  )

  return response.data.data
}

export async function deleteAdminProductImage(
  productId: string | number,
  imageId: string | number,
): Promise<void> {
  await ensureCsrfCookie()
  await http.delete(
    `/admin/products/${encodeURIComponent(String(productId))}/images/${encodeURIComponent(String(imageId))}`,
  )
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function fetchAdminCategories(
  filters: AdminCategoryFilters,
): Promise<PaginatedResponse<Category>> {
  const response = await http.get<PaginatedResponse<Category>>('/admin/categories', {
    params: filters,
  })
  return response.data
}

export async function createAdminCategory(payload: AdminCategoryPayload): Promise<Category> {
  await ensureCsrfCookie()
  const response = await http.post<ApiEnvelope<Category>>('/admin/categories', payload)
  return response.data.data
}

export async function updateAdminCategory(
  id: string | number,
  payload: AdminCategoryPayload,
): Promise<Category> {
  await ensureCsrfCookie()
  const response = await http.patch<ApiEnvelope<Category>>(
    `/admin/categories/${encodeURIComponent(String(id))}`,
    payload,
  )
  return response.data.data
}

export async function deleteAdminCategory(id: string | number): Promise<void> {
  await ensureCsrfCookie()
  await http.delete(`/admin/categories/${encodeURIComponent(String(id))}`)
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export async function fetchAdminOrders(
  filters: AdminOrderFilters,
): Promise<PaginatedResponse<OrderSummary>> {
  const response = await http.get<PaginatedResponse<OrderSummary>>('/admin/orders', {
    params: filters,
  })
  return response.data
}

export async function fetchAdminOrder(id: string | number): Promise<OrderDetail> {
  const response = await http.get<ApiEnvelope<OrderDetail>>(
    `/admin/orders/${encodeURIComponent(String(id))}`,
  )
  return response.data.data
}

export async function updateAdminOrderStatus(
  id: string | number,
  payload: UpdateOrderStatusPayload,
): Promise<OrderDetail> {
  await ensureCsrfCookie()
  const response = await http.patch<ApiEnvelope<OrderDetail>>(
    `/admin/orders/${encodeURIComponent(String(id))}/status`,
    payload,
  )
  return response.data.data
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

export async function fetchAdminCustomers(
  filters: AdminCustomerFilters,
): Promise<PaginatedResponse<CustomerSummary>> {
  const response = await http.get<PaginatedResponse<CustomerSummary>>('/admin/customers', {
    params: filters,
  })
  return response.data
}

export async function fetchAdminCustomer(id: string | number): Promise<CustomerDetail> {
  const response = await http.get<ApiEnvelope<CustomerDetail>>(
    `/admin/customers/${encodeURIComponent(String(id))}`,
  )
  return response.data.data
}

export async function updateAdminCustomer(
  id: string | number,
  payload: UpdateCustomerPayload,
): Promise<CustomerDetail> {
  await ensureCsrfCookie()
  const response = await http.patch<ApiEnvelope<CustomerDetail>>(
    `/admin/customers/${encodeURIComponent(String(id))}`,
    payload,
  )
  return response.data.data
}
