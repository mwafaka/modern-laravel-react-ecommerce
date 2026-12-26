import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../lib/query-keys'
import type { ProductFilters } from '../../lib/types'
import { fetchProduct, fetchProducts } from './api'

export function useProducts(filters: ProductFilters = {}) {
  return useQuery({
    queryKey: queryKeys.products.list(filters),
    queryFn: () => fetchProducts(filters),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}

export function useProduct(slug: string | undefined) {
  return useQuery({
    queryKey: queryKeys.products.detail(slug ?? ''),
    queryFn: () => fetchProduct(slug ?? ''),
    enabled: Boolean(slug),
    staleTime: 60_000,
  })
}
