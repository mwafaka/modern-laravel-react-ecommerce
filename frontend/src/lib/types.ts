export type UserRole = 'customer' | 'admin'

export interface User {
  id: number
  name: string
  email: string
  role: UserRole
  is_active: boolean
  created_at: string | null
}

export interface Category {
  id: number
  name: string
  slug: string
  description: string | null
  products_count: number
  created_at: string | null
  updated_at: string | null
}

export interface ProductImage {
  id: number
  url: string
  alt_text: string | null
  sort_order: number
}

export type ProductSort = 'newest' | 'price_asc' | 'price_desc' | 'name_asc' | 'name_desc'

export interface Product {
  id: number
  name: string
  slug: string
  sku: string
  description: string
  price_cents: number
  compare_at_price_cents: number | null
  discount_percentage: number | null
  currency: string
  stock_quantity: number
  in_stock: boolean
  is_active: boolean
  is_featured: boolean
  category: {
    id: number
    name: string
    slug: string
  }
  images: ProductImage[]
  primary_image_url: string | null
  created_at: string | null
  updated_at: string | null
}

export interface ProductFilters {
  search?: string
  category?: string
  min_price_cents?: number
  max_price_cents?: number
  featured?: boolean
  sort?: ProductSort
  page?: number
  per_page?: number
}

export interface PaginationMeta {
  current_page: number
  from: number | null
  last_page: number
  per_page: number
  to: number | null
  total: number
}

export interface PaginationLinks {
  first: string | null
  last: string | null
  prev: string | null
  next: string | null
}

export interface PaginatedResponse<T> {
  data: T[]
  links: PaginationLinks
  meta: PaginationMeta
}

export interface ApiEnvelope<T> {
  data: T
}

export interface CartProduct {
  id: number
  name: string
  slug: string
  price_cents: number
  compare_at_price_cents: number | null
  stock_quantity: number
  is_active: boolean
  primary_image_url: string | null
}

export interface CartItem {
  id: number
  quantity: number
  unit_price_cents: number
  line_total_cents: number
  available: boolean
  issue: string | null
  product: CartProduct
}

export interface Cart {
  id: number
  items: CartItem[]
  line_count: number
  total_quantity: number
  has_unavailable_items: boolean
  subtotal_cents: number
  shipping_total_cents: number
  total_cents: number
  free_shipping_threshold_cents: number
  currency: string
}

export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled'
export type PaymentStatus = 'pending' | 'paid'
export type PaymentMethod = 'cod'

export interface OrderCustomer {
  id: number
  name: string
  email: string
}

export interface OrderSummary {
  id: number
  order_number: string
  status: OrderStatus
  payment_status: PaymentStatus
  payment_method: PaymentMethod
  customer: OrderCustomer
  subtotal_cents: number
  shipping_total_cents: number
  total_cents: number
  currency: string
  total_quantity: number
  placed_at: string
}

export interface ShippingDetails {
  name: string
  phone: string
  address_line1: string
  address_line2: string | null
  city: string
  state: string
  postal_code: string
  country: string
}

export interface OrderItem {
  id: number
  product_id: number | null
  name: string
  sku: string
  image_url: string | null
  unit_price_cents: number
  quantity: number
  line_total_cents: number
}

export interface StatusHistoryEntry {
  id: number
  from_status: OrderStatus | null
  to_status: OrderStatus
  note: string
  changed_by: { id: number; name: string } | null
  created_at: string | null
}

export interface OrderDetail extends OrderSummary {
  shipping: ShippingDetails
  customer_note: string | null
  items: OrderItem[]
  created_at: string | null
  updated_at: string | null
  status_history: StatusHistoryEntry[]
}

export interface CheckoutPayload {
  shipping_name: string
  shipping_phone: string
  shipping_address_line1: string
  shipping_address_line2?: string
  shipping_city: string
  shipping_state: string
  shipping_postal_code: string
  shipping_country: string
  customer_note?: string
  payment_method: PaymentMethod
}

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  name: string
  email: string
  password: string
  password_confirmation: string
}

// ---------------------------------------------------------------------------
// Admin API
// ---------------------------------------------------------------------------

export interface DashboardSummary {
  revenue_cents: number
  orders_count: number
  average_order_value_cents: number
  pending_orders_count: number
  customers_count: number
  low_stock_products_count: number
}

export interface DashboardSalesPoint {
  date: string
  revenue_cents: number
  orders_count: number
}

export interface DashboardRecentOrder {
  id: number
  order_number: string
  customer_name: string
  status: OrderStatus
  payment_status: PaymentStatus
  total_cents: number
  placed_at: string
}

export interface DashboardTopProduct {
  product_id: number | null
  name: string
  sku: string
  units_sold: number
  revenue_cents: number
}

export interface DashboardLowStockProduct {
  id: number
  name: string
  sku: string
  stock_quantity: number
  threshold: number
}

export interface DashboardMetrics {
  period: number
  currency: string
  generated_at: string
  summary: DashboardSummary
  sales_series: DashboardSalesPoint[]
  recent_orders: DashboardRecentOrder[]
  top_products: DashboardTopProduct[]
  low_stock: DashboardLowStockProduct[]
}

export type AdminProductSort =
  'newest' | 'price_asc' | 'price_desc' | 'name_asc' | 'name_desc' | 'stock_asc' | 'stock_desc'

export type AdminProductStatus = 'active' | 'inactive' | 'all'
export type AdminStockFilter = 'low' | 'out'

export interface AdminProductFilters {
  search?: string
  category_id?: number
  status?: AdminProductStatus
  stock?: AdminStockFilter
  sort?: AdminProductSort
  page?: number
  per_page?: number
}

export interface AdminProductPayload {
  category_id: number
  name: string
  sku: string
  description: string
  price_cents: number
  compare_at_price_cents: number | null
  stock_quantity: number
  is_active: boolean
  is_featured: boolean
}

export type AdminCategorySort = 'name_asc' | 'name_desc' | 'newest'

export interface AdminCategoryFilters {
  search?: string
  sort?: AdminCategorySort
  page?: number
  per_page?: number
}

export interface AdminCategoryPayload {
  name: string
  description: string | null
}

export type AdminOrderSort = 'newest' | 'oldest' | 'total_desc' | 'total_asc'

export interface AdminOrderFilters {
  search?: string
  status?: OrderStatus
  payment_status?: PaymentStatus
  from?: string
  to?: string
  sort?: AdminOrderSort
  page?: number
  per_page?: number
}

export type AdminOrderTargetStatus = Exclude<OrderStatus, 'pending'>

export interface UpdateOrderStatusPayload {
  status: AdminOrderTargetStatus
  note?: string
}

export type AdminCustomerSort = 'newest' | 'name_asc' | 'name_desc'
export type AdminCustomerStatus = 'active' | 'inactive'

export interface AdminCustomerFilters {
  search?: string
  status?: AdminCustomerStatus
  sort?: AdminCustomerSort
  page?: number
  per_page?: number
}

export interface CustomerSummary {
  id: number
  name: string
  email: string
  is_active: boolean
  orders_count: number
  total_spent_cents: number
  last_order_at: string | null
  created_at: string | null
}

export interface CustomerDetail extends CustomerSummary {
  recent_orders: OrderSummary[]
}

export interface UpdateCustomerPayload {
  is_active: boolean
}
