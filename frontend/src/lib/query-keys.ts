import type {
  AdminCategoryFilters,
  AdminCustomerFilters,
  AdminOrderFilters,
  AdminProductFilters,
  ProductFilters,
} from './types'

type QueryParamValue = string | number | boolean

function compactParams(filters: object): Record<string, QueryParamValue> {
  const record: Record<string, QueryParamValue> = {}

  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      if (typeof value === 'string' && value === '') {
        continue
      }
      record[key] = value
    }
  }

  return record
}

export const queryKeys = {
  me: ['auth', 'me'] as const,
  categories: ['categories'] as const,
  products: {
    all: ['products'] as const,
    list: (filters: ProductFilters) => ['products', 'list', compactParams(filters)] as const,
    detail: (slug: string) => ['products', 'detail', slug] as const,
  },
  cart: ['cart'] as const,
  orders: {
    all: ['orders'] as const,
    list: (page: number) => ['orders', 'list', { page }] as const,
    detail: (id: string | number) => ['orders', 'detail', String(id)] as const,
  },
  admin: {
    all: ['admin'] as const,
    dashboardAll: ['admin', 'dashboard'] as const,
    dashboard: (period: number) => ['admin', 'dashboard', { period }] as const,
    products: {
      all: ['admin', 'products'] as const,
      lists: () => ['admin', 'products', 'list'] as const,
      list: (filters: AdminProductFilters) =>
        ['admin', 'products', 'list', compactParams(filters)] as const,
      detail: (id: string | number) => ['admin', 'products', 'detail', String(id)] as const,
    },
    categories: {
      all: ['admin', 'categories'] as const,
      lists: () => ['admin', 'categories', 'list'] as const,
      list: (filters: AdminCategoryFilters) =>
        ['admin', 'categories', 'list', compactParams(filters)] as const,
      options: ['admin', 'categories', 'options'] as const,
      detail: (id: string | number) => ['admin', 'categories', 'detail', String(id)] as const,
    },
    orders: {
      all: ['admin', 'orders'] as const,
      lists: () => ['admin', 'orders', 'list'] as const,
      list: (filters: AdminOrderFilters) =>
        ['admin', 'orders', 'list', compactParams(filters)] as const,
      detail: (id: string | number) => ['admin', 'orders', 'detail', String(id)] as const,
    },
    customers: {
      all: ['admin', 'customers'] as const,
      lists: () => ['admin', 'customers', 'list'] as const,
      list: (filters: AdminCustomerFilters) =>
        ['admin', 'customers', 'list', compactParams(filters)] as const,
      detail: (id: string | number) => ['admin', 'customers', 'detail', String(id)] as const,
    },
  },
}
