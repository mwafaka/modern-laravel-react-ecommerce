import type {
  AdminCategoryFilters,
  AdminCategorySort,
  AdminCustomerFilters,
  AdminCustomerSort,
  AdminCustomerStatus,
  AdminOrderFilters,
  AdminOrderSort,
  AdminOrderTargetStatus,
  AdminProductFilters,
  AdminProductSort,
  AdminProductStatus,
  AdminStockFilter,
  OrderStatus,
  PaymentStatus,
} from '../../lib/types'

export const DASHBOARD_PERIODS = [7, 30, 90] as const
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number]

export function parseDashboardPeriod(raw: string | null): DashboardPeriod {
  if (raw === '7') return 7
  if (raw === '90') return 90
  return 30
}

export const ADMIN_PRODUCT_SORTS: ReadonlyArray<{ value: AdminProductSort; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'name_asc', label: 'Name: A to Z' },
  { value: 'name_desc', label: 'Name: Z to A' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'stock_asc', label: 'Stock: low to high' },
  { value: 'stock_desc', label: 'Stock: high to low' },
]

export const ADMIN_PRODUCT_STATUSES: ReadonlyArray<{ value: AdminProductStatus; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
]

export const ADMIN_STOCK_FILTERS: ReadonlyArray<{ value: AdminStockFilter; label: string }> = [
  { value: 'low', label: 'Low stock' },
  { value: 'out', label: 'Out of stock' },
]

export const ADMIN_CATEGORY_SORTS: ReadonlyArray<{ value: AdminCategorySort; label: string }> = [
  { value: 'name_asc', label: 'Name: A to Z' },
  { value: 'name_desc', label: 'Name: Z to A' },
  { value: 'newest', label: 'Newest first' },
]

export const ADMIN_ORDER_SORTS: ReadonlyArray<{ value: AdminOrderSort; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'total_desc', label: 'Total: high to low' },
  { value: 'total_asc', label: 'Total: low to high' },
]

export const ADMIN_ORDER_STATUSES: ReadonlyArray<{ value: OrderStatus; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
]

export const ADMIN_PAYMENT_STATUSES: ReadonlyArray<{ value: PaymentStatus; label: string }> = [
  { value: 'pending', label: 'Payment pending' },
  { value: 'paid', label: 'Paid' },
]

export const ADMIN_CUSTOMER_SORTS: ReadonlyArray<{ value: AdminCustomerSort; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'name_asc', label: 'Name: A to Z' },
  { value: 'name_desc', label: 'Name: Z to A' },
]

export const ADMIN_CUSTOMER_STATUSES: ReadonlyArray<{
  value: AdminCustomerStatus
  label: string
}> = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
]

export const ADMIN_ORDER_TRANSITIONS: Record<OrderStatus, AdminOrderTargetStatus[]> = {
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
}

export function orderStatusActionLabel(status: AdminOrderTargetStatus): string {
  switch (status) {
    case 'processing':
      return 'Start processing'
    case 'shipped':
      return 'Mark as shipped'
    case 'delivered':
      return 'Mark as delivered'
    case 'cancelled':
      return 'Cancel order'
  }
}

const PRODUCT_SORT_VALUES = new Set<string>(ADMIN_PRODUCT_SORTS.map((option) => option.value))
const PRODUCT_STATUS_VALUES = new Set<string>(ADMIN_PRODUCT_STATUSES.map((option) => option.value))
const STOCK_FILTER_VALUES = new Set<string>(ADMIN_STOCK_FILTERS.map((option) => option.value))
const CATEGORY_SORT_VALUES = new Set<string>(ADMIN_CATEGORY_SORTS.map((option) => option.value))
const ORDER_SORT_VALUES = new Set<string>(ADMIN_ORDER_SORTS.map((option) => option.value))
const ORDER_STATUS_VALUES = new Set<string>(ADMIN_ORDER_STATUSES.map((option) => option.value))
const PAYMENT_STATUS_VALUES = new Set<string>(ADMIN_PAYMENT_STATUSES.map((option) => option.value))
const CUSTOMER_SORT_VALUES = new Set<string>(ADMIN_CUSTOMER_SORTS.map((option) => option.value))
const CUSTOMER_STATUS_VALUES = new Set<string>(
  ADMIN_CUSTOMER_STATUSES.map((option) => option.value),
)

function parsePositiveInteger(raw: string | null): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) {
    return undefined
  }

  const parsed = Number.parseInt(raw, 10)
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : undefined
}

function parseSearch(raw: string | null): string | undefined {
  const trimmed = raw?.trim() ?? ''
  return trimmed === '' ? undefined : trimmed.slice(0, 100)
}

function parsePerPage(raw: string | null): number | undefined {
  const parsed = parsePositiveInteger(raw)
  return parsed !== undefined && parsed <= 100 ? parsed : undefined
}

function parseEnumValue<T extends string>(
  raw: string | null,
  allowed: ReadonlySet<string>,
): T | undefined {
  return raw && allowed.has(raw) ? (raw as T) : undefined
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const [year, month, day] = value.split('-').map(Number)

  if (year === undefined || month === undefined || day === undefined) {
    return false
  }

  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

function parseDate(raw: string | null): string | undefined {
  if (!raw) {
    return undefined
  }

  return isIsoDate(raw) ? raw : undefined
}

export function parseAdminProductFilters(params: URLSearchParams): AdminProductFilters {
  const stock = parseEnumValue<AdminStockFilter>(params.get('stock'), STOCK_FILTER_VALUES)
  const sort = parseEnumValue<AdminProductSort>(params.get('sort'), PRODUCT_SORT_VALUES)
  const status = parseEnumValue<AdminProductStatus>(params.get('status'), PRODUCT_STATUS_VALUES)

  return {
    search: parseSearch(params.get('search')),
    category_id: parsePositiveInteger(params.get('category_id')),
    status: status ?? 'all',
    stock,
    sort: sort ?? 'newest',
    page: parsePositiveInteger(params.get('page')) ?? 1,
    per_page: parsePerPage(params.get('per_page')),
  }
}

export function adminProductFiltersToSearchParams(filters: AdminProductFilters): URLSearchParams {
  const params = new URLSearchParams()

  if (filters.search?.trim()) params.set('search', filters.search.trim())
  if (filters.category_id !== undefined) params.set('category_id', String(filters.category_id))
  if (filters.status && filters.status !== 'all') params.set('status', filters.status)
  if (filters.stock) params.set('stock', filters.stock)
  if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort)
  if (filters.page !== undefined && filters.page > 1) params.set('page', String(filters.page))
  if (filters.per_page !== undefined) params.set('per_page', String(filters.per_page))

  return params
}

export function hasActiveAdminProductFilters(filters: AdminProductFilters): boolean {
  return Boolean(
    filters.search ||
    filters.category_id !== undefined ||
    (filters.status && filters.status !== 'all') ||
    filters.stock,
  )
}

export function parseAdminCategoryFilters(params: URLSearchParams): AdminCategoryFilters {
  const sort = parseEnumValue<AdminCategorySort>(params.get('sort'), CATEGORY_SORT_VALUES)

  return {
    search: parseSearch(params.get('search')),
    sort: sort ?? 'name_asc',
    page: parsePositiveInteger(params.get('page')) ?? 1,
    per_page: parsePerPage(params.get('per_page')),
  }
}

export function adminCategoryFiltersToSearchParams(filters: AdminCategoryFilters): URLSearchParams {
  const params = new URLSearchParams()

  if (filters.search?.trim()) params.set('search', filters.search.trim())
  if (filters.sort && filters.sort !== 'name_asc') params.set('sort', filters.sort)
  if (filters.page !== undefined && filters.page > 1) params.set('page', String(filters.page))
  if (filters.per_page !== undefined) params.set('per_page', String(filters.per_page))

  return params
}

export function parseAdminOrderFilters(params: URLSearchParams): AdminOrderFilters {
  const status = parseEnumValue<OrderStatus>(params.get('status'), ORDER_STATUS_VALUES)
  const paymentStatus = parseEnumValue<PaymentStatus>(
    params.get('payment_status'),
    PAYMENT_STATUS_VALUES,
  )
  const sort = parseEnumValue<AdminOrderSort>(params.get('sort'), ORDER_SORT_VALUES)

  return {
    search: parseSearch(params.get('search')),
    status,
    payment_status: paymentStatus,
    from: parseDate(params.get('from')),
    to: parseDate(params.get('to')),
    sort: sort ?? 'newest',
    page: parsePositiveInteger(params.get('page')) ?? 1,
    per_page: parsePerPage(params.get('per_page')),
  }
}

export function adminOrderFiltersToSearchParams(filters: AdminOrderFilters): URLSearchParams {
  const params = new URLSearchParams()

  if (filters.search?.trim()) params.set('search', filters.search.trim())
  if (filters.status) params.set('status', filters.status)
  if (filters.payment_status) params.set('payment_status', filters.payment_status)
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort)
  if (filters.page !== undefined && filters.page > 1) params.set('page', String(filters.page))
  if (filters.per_page !== undefined) params.set('per_page', String(filters.per_page))

  return params
}

export function hasActiveAdminOrderFilters(filters: AdminOrderFilters): boolean {
  return Boolean(
    filters.search || filters.status || filters.payment_status || filters.from || filters.to,
  )
}

export function parseAdminCustomerFilters(params: URLSearchParams): AdminCustomerFilters {
  const status = parseEnumValue<AdminCustomerStatus>(params.get('status'), CUSTOMER_STATUS_VALUES)
  const sort = parseEnumValue<AdminCustomerSort>(params.get('sort'), CUSTOMER_SORT_VALUES)

  return {
    search: parseSearch(params.get('search')),
    status,
    sort: sort ?? 'newest',
    page: parsePositiveInteger(params.get('page')) ?? 1,
    per_page: parsePerPage(params.get('per_page')),
  }
}

export function adminCustomerFiltersToSearchParams(filters: AdminCustomerFilters): URLSearchParams {
  const params = new URLSearchParams()

  if (filters.search?.trim()) params.set('search', filters.search.trim())
  if (filters.status) params.set('status', filters.status)
  if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort)
  if (filters.page !== undefined && filters.page > 1) params.set('page', String(filters.page))
  if (filters.per_page !== undefined) params.set('per_page', String(filters.per_page))

  return params
}

export function hasActiveAdminCustomerFilters(filters: AdminCustomerFilters): boolean {
  return Boolean(filters.search || filters.status)
}
