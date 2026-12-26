import { describe, expect, it } from 'vitest'
import {
  centsToDollarsInput,
  dollarsToCents,
  filtersToSearchParams,
  hasActiveCatalogFilters,
  parseCatalogFilters,
} from './catalogParams'

describe('catalog parameter helpers', () => {
  it('parses valid filters and ignores unknown or malformed values', () => {
    const filters = parseCatalogFilters(
      new URLSearchParams({
        search: '  lamp  ',
        category: 'lighting',
        min_price_cents: '2000',
        max_price_cents: '15000',
        featured: '1',
        sort: 'price_asc',
        page: '3',
        per_page: '24',
      }),
    )

    expect(filters).toEqual({
      search: 'lamp',
      category: 'lighting',
      min_price_cents: 2000,
      max_price_cents: 15000,
      featured: true,
      sort: 'price_asc',
      page: 3,
      per_page: 24,
    })
  })

  it('falls back to safe defaults for malformed values', () => {
    const filters = parseCatalogFilters(
      new URLSearchParams({
        search: '   ',
        category: '   ',
        min_price_cents: '-5',
        max_price_cents: 'abc',
        featured: 'yes',
        sort: 'cheapest',
        page: '0',
        per_page: '99',
      }),
    )

    expect(filters).toEqual({
      search: undefined,
      category: undefined,
      min_price_cents: undefined,
      max_price_cents: undefined,
      featured: undefined,
      sort: 'newest',
      page: 1,
      per_page: undefined,
    })
  })

  it('caps search length at 100 characters', () => {
    const filters = parseCatalogFilters(new URLSearchParams({ search: 'a'.repeat(150) }))
    expect(filters.search).toHaveLength(100)
  })

  it('serializes filters while omitting defaults', () => {
    const params = filtersToSearchParams({
      search: ' lamp ',
      category: 'lighting',
      min_price_cents: 2000,
      max_price_cents: 0,
      featured: true,
      sort: 'price_desc',
      page: 2,
      per_page: 24,
    })

    expect(params.toString()).toBe(
      'search=lamp&category=lighting&min_price_cents=2000&max_price_cents=0&featured=1&sort=price_desc&page=2&per_page=24',
    )

    expect(filtersToSearchParams({ sort: 'newest', page: 1, featured: false }).toString()).toBe('')
  })

  it('round-trips filters through a query string', () => {
    const original = {
      search: 'mug',
      category: 'kitchen-dining',
      min_price_cents: 1000,
      max_price_cents: 5000,
      featured: true,
      sort: 'name_asc' as const,
      page: 2,
    }

    expect(parseCatalogFilters(filtersToSearchParams(original))).toEqual(original)
  })

  it('detects active filters without counting sort or page', () => {
    expect(hasActiveCatalogFilters({ sort: 'price_asc', page: 4 })).toBe(false)
    expect(hasActiveCatalogFilters({ featured: true })).toBe(true)
    expect(hasActiveCatalogFilters({ max_price_cents: 0 })).toBe(true)
    expect(hasActiveCatalogFilters({ category: 'lighting' })).toBe(true)
  })

  it('converts dollars to cents safely', () => {
    expect(dollarsToCents('')).toBeUndefined()
    expect(dollarsToCents('  ')).toBeUndefined()
    expect(dollarsToCents('0')).toBe(0)
    expect(dollarsToCents('129')).toBe(12_900)
    expect(dollarsToCents('12.5')).toBe(1250)
    expect(dollarsToCents('0.99')).toBe(99)
    expect(dollarsToCents('10.999')).toBeNull()
    expect(dollarsToCents('-4')).toBeNull()
    expect(dollarsToCents('abc')).toBeNull()
    expect(dollarsToCents('1e3')).toBeNull()
  })

  it('formats cents back into editable dollar inputs', () => {
    expect(centsToDollarsInput(undefined)).toBe('')
    expect(centsToDollarsInput(12_900)).toBe('129')
    expect(centsToDollarsInput(1250)).toBe('12.50')
  })
})
