import { describe, expect, it } from 'vitest'
import type {
  AdminCategoryFilters,
  AdminCustomerFilters,
  AdminOrderFilters,
  AdminProductFilters,
} from '../../lib/types'
import {
  ADMIN_CATEGORY_SORTS,
  ADMIN_CUSTOMER_SORTS,
  ADMIN_CUSTOMER_STATUSES,
  ADMIN_ORDER_SORTS,
  ADMIN_ORDER_STATUSES,
  ADMIN_ORDER_TRANSITIONS,
  ADMIN_PAYMENT_STATUSES,
  ADMIN_PRODUCT_SORTS,
  ADMIN_PRODUCT_STATUSES,
  ADMIN_STOCK_FILTERS,
  DASHBOARD_PERIODS,
  adminCategoryFiltersToSearchParams,
  adminCustomerFiltersToSearchParams,
  adminOrderFiltersToSearchParams,
  adminProductFiltersToSearchParams,
  hasActiveAdminCustomerFilters,
  hasActiveAdminOrderFilters,
  hasActiveAdminProductFilters,
  isIsoDate,
  orderStatusActionLabel,
  parseAdminCategoryFilters,
  parseAdminCustomerFilters,
  parseAdminOrderFilters,
  parseAdminProductFilters,
  parseDashboardPeriod,
} from './params'

describe('dashboard period', () => {
  it('supports only 7, 30, and 90 day periods with 30 as the default', () => {
    expect(DASHBOARD_PERIODS).toEqual([7, 30, 90])
    expect(parseDashboardPeriod('7')).toBe(7)
    expect(parseDashboardPeriod('30')).toBe(30)
    expect(parseDashboardPeriod('90')).toBe(90)
    expect(parseDashboardPeriod(null)).toBe(30)
    expect(parseDashboardPeriod('')).toBe(30)
    expect(parseDashboardPeriod('14')).toBe(30)
    expect(parseDashboardPeriod('90days')).toBe(30)
  })
})

describe('admin filter option definitions', () => {
  it('exposes the expected labels for every admin filter and sort control', () => {
    expect(ADMIN_PRODUCT_SORTS).toEqual([
      { value: 'newest', label: 'Newest first' },
      { value: 'name_asc', label: 'Name: A to Z' },
      { value: 'name_desc', label: 'Name: Z to A' },
      { value: 'price_asc', label: 'Price: low to high' },
      { value: 'price_desc', label: 'Price: high to low' },
      { value: 'stock_asc', label: 'Stock: low to high' },
      { value: 'stock_desc', label: 'Stock: high to low' },
    ])
    expect(ADMIN_PRODUCT_STATUSES).toEqual([
      { value: 'all', label: 'All statuses' },
      { value: 'active', label: 'Active' },
      { value: 'inactive', label: 'Inactive' },
    ])
    expect(ADMIN_STOCK_FILTERS).toEqual([
      { value: 'low', label: 'Low stock' },
      { value: 'out', label: 'Out of stock' },
    ])
    expect(ADMIN_CATEGORY_SORTS).toEqual([
      { value: 'name_asc', label: 'Name: A to Z' },
      { value: 'name_desc', label: 'Name: Z to A' },
      { value: 'newest', label: 'Newest first' },
    ])
    expect(ADMIN_ORDER_SORTS).toEqual([
      { value: 'newest', label: 'Newest first' },
      { value: 'oldest', label: 'Oldest first' },
      { value: 'total_desc', label: 'Total: high to low' },
      { value: 'total_asc', label: 'Total: low to high' },
    ])
    expect(ADMIN_ORDER_STATUSES).toEqual([
      { value: 'pending', label: 'Pending' },
      { value: 'processing', label: 'Processing' },
      { value: 'shipped', label: 'Shipped' },
      { value: 'delivered', label: 'Delivered' },
      { value: 'cancelled', label: 'Cancelled' },
    ])
    expect(ADMIN_PAYMENT_STATUSES).toEqual([
      { value: 'pending', label: 'Payment pending' },
      { value: 'paid', label: 'Paid' },
    ])
    expect(ADMIN_CUSTOMER_SORTS).toEqual([
      { value: 'newest', label: 'Newest first' },
      { value: 'name_asc', label: 'Name: A to Z' },
      { value: 'name_desc', label: 'Name: Z to A' },
    ])
    expect(ADMIN_CUSTOMER_STATUSES).toEqual([
      { value: 'active', label: 'Active' },
      { value: 'inactive', label: 'Inactive' },
    ])
  })
})

describe('order status transitions', () => {
  it('allows only the fulfilment state machine transitions', () => {
    expect(ADMIN_ORDER_TRANSITIONS).toEqual({
      pending: ['processing', 'cancelled'],
      processing: ['shipped', 'cancelled'],
      shipped: ['delivered'],
      delivered: [],
      cancelled: [],
    })
    expect(ADMIN_ORDER_TRANSITIONS.pending).not.toBe(ADMIN_ORDER_TRANSITIONS.processing)
  })

  it('provides an action label for every target status', () => {
    expect(orderStatusActionLabel('processing')).toBe('Start processing')
    expect(orderStatusActionLabel('shipped')).toBe('Mark as shipped')
    expect(orderStatusActionLabel('delivered')).toBe('Mark as delivered')
    expect(orderStatusActionLabel('cancelled')).toBe('Cancel order')
  })
})

describe('isIsoDate', () => {
  it('accepts real calendar dates in YYYY-MM-DD format', () => {
    expect(isIsoDate('2026-05-12')).toBe(true)
    expect(isIsoDate('2024-02-29')).toBe(true)
    expect(isIsoDate('2026-01-01')).toBe(true)
    expect(isIsoDate('2026-12-31')).toBe(true)
  })

  it('rejects malformed and impossible dates', () => {
    expect(isIsoDate('')).toBe(false)
    expect(isIsoDate('not-a-date')).toBe(false)
    expect(isIsoDate('2026-5-1')).toBe(false)
    expect(isIsoDate('2026-05-12T00:00:00Z')).toBe(false)
    expect(isIsoDate('2025-02-29')).toBe(false)
    expect(isIsoDate('2026-04-31')).toBe(false)
    expect(isIsoDate('2026-13-01')).toBe(false)
    expect(isIsoDate('2026-00-10')).toBe(false)
    expect(isIsoDate('2026-01-00')).toBe(false)
  })
})

describe('admin product filters', () => {
  it('parses defaults and ignores invalid values', () => {
    expect(parseAdminProductFilters(new URLSearchParams())).toEqual({
      search: undefined,
      category_id: undefined,
      status: 'all',
      stock: undefined,
      sort: 'newest',
      page: 1,
      per_page: undefined,
    })

    const longSearch = 'x'.repeat(120)
    expect(
      parseAdminProductFilters(
        new URLSearchParams(
          `search=${longSearch}&category_id=0&status=bogus&stock=bogus&sort=bogus&page=-2&per_page=101`,
        ),
      ),
    ).toEqual({
      search: 'x'.repeat(100),
      category_id: undefined,
      status: 'all',
      stock: undefined,
      sort: 'newest',
      page: 1,
      per_page: undefined,
    })

    expect(
      parseAdminProductFilters(
        new URLSearchParams('category_id=abc&page=2.5&per_page=0&search=%20%20%20&status=all'),
      ),
    ).toEqual({
      search: undefined,
      category_id: undefined,
      status: 'all',
      stock: undefined,
      sort: 'newest',
      page: 1,
      per_page: undefined,
    })
  })

  it('parses valid search, category, status, stock, sort, and pagination values', () => {
    expect(
      parseAdminProductFilters(
        new URLSearchParams(
          'search=%20%20lamp%20%20&category_id=4&status=inactive&stock=low&sort=price_desc&page=3&per_page=50',
        ),
      ),
    ).toEqual({
      search: 'lamp',
      category_id: 4,
      status: 'inactive',
      stock: 'low',
      sort: 'price_desc',
      page: 3,
      per_page: 50,
    })
  })

  it('serializes only non-default values in a stable order', () => {
    const defaults: AdminProductFilters = { status: 'all', sort: 'newest', page: 1 }
    expect(adminProductFiltersToSearchParams(defaults).toString()).toBe('')
    expect(adminProductFiltersToSearchParams({ search: '   ' }).toString()).toBe('')

    expect(
      adminProductFiltersToSearchParams({
        search: '  lamp  ',
        category_id: 4,
        status: 'inactive',
        stock: 'out',
        sort: 'stock_asc',
        page: 3,
        per_page: 50,
      }).toString(),
    ).toBe('search=lamp&category_id=4&status=inactive&stock=out&sort=stock_asc&page=3&per_page=50')
    expect(adminProductFiltersToSearchParams({ search: 'mug', page: 2 }).toString()).toBe(
      'search=mug&page=2',
    )
  })

  it('detects active filters without counting sort or pagination', () => {
    const base: AdminProductFilters = { status: 'all', sort: 'newest', page: 1 }
    expect(hasActiveAdminProductFilters(base)).toBe(false)
    expect(hasActiveAdminProductFilters({ ...base, sort: 'price_asc', page: 2 })).toBe(false)
    expect(hasActiveAdminProductFilters({ ...base, search: 'lamp' })).toBe(true)
    expect(hasActiveAdminProductFilters({ ...base, category_id: 2 })).toBe(true)
    expect(hasActiveAdminProductFilters({ ...base, status: 'active' })).toBe(true)
    expect(hasActiveAdminProductFilters({ ...base, stock: 'low' })).toBe(true)
  })
})

describe('admin category filters', () => {
  it('parses defaults, valid values, and ignores invalid values', () => {
    expect(parseAdminCategoryFilters(new URLSearchParams())).toEqual({
      search: undefined,
      sort: 'name_asc',
      page: 1,
      per_page: undefined,
    })
    expect(
      parseAdminCategoryFilters(
        new URLSearchParams('search=home&sort=name_desc&page=2&per_page=10'),
      ),
    ).toEqual({
      search: 'home',
      sort: 'name_desc',
      page: 2,
      per_page: 10,
    })
    expect(
      parseAdminCategoryFilters(
        new URLSearchParams('search=%20&sort=price_asc&page=0&per_page=200'),
      ),
    ).toEqual({
      search: undefined,
      sort: 'name_asc',
      page: 1,
      per_page: undefined,
    })
  })

  it('serializes only non-default values in a stable order', () => {
    const defaults: AdminCategoryFilters = { sort: 'name_asc', page: 1 }
    expect(adminCategoryFiltersToSearchParams(defaults).toString()).toBe('')
    expect(
      adminCategoryFiltersToSearchParams({
        search: 'home',
        sort: 'newest',
        page: 2,
        per_page: 5,
      }).toString(),
    ).toBe('search=home&sort=newest&page=2&per_page=5')
    expect(
      adminCategoryFiltersToSearchParams({
        search: '  lighting ',
        sort: 'name_asc',
        page: 1,
      }).toString(),
    ).toBe('search=lighting')
  })
})

describe('admin order filters', () => {
  it('parses defaults and ignores invalid values and dates', () => {
    expect(parseAdminOrderFilters(new URLSearchParams())).toEqual({
      search: undefined,
      status: undefined,
      payment_status: undefined,
      from: undefined,
      to: undefined,
      sort: 'newest',
      page: 1,
      per_page: undefined,
    })
    expect(
      parseAdminOrderFilters(
        new URLSearchParams(
          'status=bogus&payment_status=bogus&from=2026-02-30&to=2026-5-1&sort=bogus&page=0&per_page=0',
        ),
      ),
    ).toEqual({
      search: undefined,
      status: undefined,
      payment_status: undefined,
      from: undefined,
      to: undefined,
      sort: 'newest',
      page: 1,
      per_page: undefined,
    })
  })

  it('parses valid values and ISO dates', () => {
    expect(
      parseAdminOrderFilters(
        new URLSearchParams(
          'search=%20VY-01%20&status=shipped&payment_status=paid&from=2026-05-01&to=2026-05-31&sort=total_desc&page=2&per_page=15',
        ),
      ),
    ).toEqual({
      search: 'VY-01',
      status: 'shipped',
      payment_status: 'paid',
      from: '2026-05-01',
      to: '2026-05-31',
      sort: 'total_desc',
      page: 2,
      per_page: 15,
    })
  })

  it('serializes only non-default values in a stable order', () => {
    const defaults: AdminOrderFilters = { sort: 'newest', page: 1 }
    expect(adminOrderFiltersToSearchParams(defaults).toString()).toBe('')
    expect(
      adminOrderFiltersToSearchParams({
        search: ' VY-01 ',
        status: 'shipped',
        payment_status: 'paid',
        from: '2026-05-01',
        to: '2026-05-31',
        sort: 'total_desc',
        page: 2,
        per_page: 15,
      }).toString(),
    ).toBe(
      'search=VY-01&status=shipped&payment_status=paid&from=2026-05-01&to=2026-05-31&sort=total_desc&page=2&per_page=15',
    )
    expect(
      adminOrderFiltersToSearchParams({ status: 'pending', sort: 'newest', page: 1 }).toString(),
    ).toBe('status=pending')
  })

  it('detects active filters without counting sort or pagination', () => {
    const base: AdminOrderFilters = { sort: 'newest', page: 1 }
    expect(hasActiveAdminOrderFilters(base)).toBe(false)
    expect(hasActiveAdminOrderFilters({ ...base, sort: 'oldest', page: 2 })).toBe(false)
    expect(hasActiveAdminOrderFilters({ ...base, search: 'maya' })).toBe(true)
    expect(hasActiveAdminOrderFilters({ ...base, status: 'pending' })).toBe(true)
    expect(hasActiveAdminOrderFilters({ ...base, payment_status: 'paid' })).toBe(true)
    expect(hasActiveAdminOrderFilters({ ...base, from: '2026-05-01' })).toBe(true)
    expect(hasActiveAdminOrderFilters({ ...base, to: '2026-05-31' })).toBe(true)
  })
})

describe('admin customer filters', () => {
  it('parses defaults, valid values, and ignores invalid values', () => {
    expect(parseAdminCustomerFilters(new URLSearchParams())).toEqual({
      search: undefined,
      status: undefined,
      sort: 'newest',
      page: 1,
      per_page: undefined,
    })
    expect(
      parseAdminCustomerFilters(
        new URLSearchParams('search=elliot&status=inactive&sort=name_asc&page=2&per_page=10'),
      ),
    ).toEqual({
      search: 'elliot',
      status: 'inactive',
      sort: 'name_asc',
      page: 2,
      per_page: 10,
    })
    expect(
      parseAdminCustomerFilters(
        new URLSearchParams('search=%20%20&status=pending&sort=total_desc&page=-1&per_page=101'),
      ),
    ).toEqual({
      search: undefined,
      status: undefined,
      sort: 'newest',
      page: 1,
      per_page: undefined,
    })
  })

  it('serializes only non-default values in a stable order', () => {
    const defaults: AdminCustomerFilters = { sort: 'newest', page: 1 }
    expect(adminCustomerFiltersToSearchParams(defaults).toString()).toBe('')
    expect(
      adminCustomerFiltersToSearchParams({
        search: ' elliot ',
        status: 'inactive',
        sort: 'name_asc',
        page: 2,
        per_page: 10,
      }).toString(),
    ).toBe('search=elliot&status=inactive&sort=name_asc&page=2&per_page=10')
    expect(
      adminCustomerFiltersToSearchParams({ status: 'active', sort: 'newest', page: 1 }).toString(),
    ).toBe('status=active')
  })

  it('detects active filters without counting sort or pagination', () => {
    const base: AdminCustomerFilters = { sort: 'newest', page: 1 }
    expect(hasActiveAdminCustomerFilters(base)).toBe(false)
    expect(hasActiveAdminCustomerFilters({ ...base, sort: 'name_desc', page: 2 })).toBe(false)
    expect(hasActiveAdminCustomerFilters({ ...base, search: 'maya' })).toBe(true)
    expect(hasActiveAdminCustomerFilters({ ...base, status: 'active' })).toBe(true)
  })
})
