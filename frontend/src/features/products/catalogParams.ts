import type { ProductFilters, ProductSort } from '../../lib/types'

export const CATALOG_SORTS: ReadonlyArray<{ value: ProductSort; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'name_asc', label: 'Name: A to Z' },
  { value: 'name_desc', label: 'Name: Z to A' },
]

const SORT_VALUES = new Set<string>(CATALOG_SORTS.map((sort) => sort.value))

function parseNonNegativeInteger(raw: string | null): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) {
    return undefined
  }

  const parsed = Number.parseInt(raw, 10)
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined
}

function parsePositiveInteger(raw: string | null): number | undefined {
  const parsed = parseNonNegativeInteger(raw)
  return parsed !== undefined && parsed >= 1 ? parsed : undefined
}

export function parseCatalogFilters(params: URLSearchParams): ProductFilters {
  const rawSearch = params.get('search')?.trim() ?? ''
  const search = rawSearch === '' ? undefined : rawSearch.slice(0, 100)
  const category = params.get('category')?.trim() || undefined
  const minPrice = parseNonNegativeInteger(params.get('min_price_cents'))
  const maxPrice = parseNonNegativeInteger(params.get('max_price_cents'))
  const featuredValue = params.get('featured')
  const featured = featuredValue === '1' || featuredValue === 'true' ? true : undefined
  const sortValue = params.get('sort')
  const sort: ProductSort =
    sortValue && SORT_VALUES.has(sortValue) ? (sortValue as ProductSort) : 'newest'
  const page = parsePositiveInteger(params.get('page')) ?? 1
  const perPageRaw = parsePositiveInteger(params.get('per_page'))
  const perPage = perPageRaw !== undefined && perPageRaw <= 48 ? perPageRaw : undefined

  return {
    search,
    category,
    min_price_cents: minPrice,
    max_price_cents: maxPrice,
    featured,
    sort,
    page,
    per_page: perPage,
  }
}

/**
 * Serialize catalog filters back to a clean URL. Defaults are omitted so shared
 * links stay short and query keys stay stable.
 */
export function filtersToSearchParams(filters: ProductFilters): URLSearchParams {
  const params = new URLSearchParams()

  if (filters.search?.trim()) params.set('search', filters.search.trim())
  if (filters.category) params.set('category', filters.category)
  if (filters.min_price_cents !== undefined) {
    params.set('min_price_cents', String(filters.min_price_cents))
  }
  if (filters.max_price_cents !== undefined) {
    params.set('max_price_cents', String(filters.max_price_cents))
  }
  if (filters.featured === true) params.set('featured', '1')
  if (filters.sort && filters.sort !== 'newest') params.set('sort', filters.sort)
  if (filters.page !== undefined && filters.page > 1) params.set('page', String(filters.page))
  if (filters.per_page !== undefined) params.set('per_page', String(filters.per_page))

  return params
}

export function hasActiveCatalogFilters(filters: ProductFilters): boolean {
  return Boolean(
    filters.search ||
    filters.category ||
    filters.min_price_cents !== undefined ||
    filters.max_price_cents !== undefined ||
    filters.featured === true,
  )
}

export function dollarsToCents(raw: string): number | undefined | null {
  const trimmed = raw.trim()

  if (trimmed === '') {
    return undefined
  }

  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null
  }

  const dollars = Number.parseFloat(trimmed)

  if (!Number.isFinite(dollars) || dollars < 0) {
    return null
  }

  return Math.round(dollars * 100)
}

export function centsToDollarsInput(cents: number | undefined): string {
  if (cents === undefined) {
    return ''
  }

  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)
}
