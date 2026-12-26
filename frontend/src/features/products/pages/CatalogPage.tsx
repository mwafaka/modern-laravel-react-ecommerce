import { ArrowRight, PackageOpen, Search, SlidersHorizontal, X } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { ProductGrid } from '../../../components/product/ProductGrid'
import { ProductGridSkeleton } from '../../../components/product/ProductGridSkeleton'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { Input } from '../../../components/ui/Input'
import { Pagination } from '../../../components/ui/Pagination'
import { Select } from '../../../components/ui/Select'
import { useDebouncedValue } from '../../../hooks/useDebouncedValue'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { formatMoney } from '../../../lib/format'
import type { ProductFilters } from '../../../lib/types'
import { scrollToTop } from '../../../lib/utils'
import { useCategories } from '../../categories/hooks'
import {
  CATALOG_SORTS,
  centsToDollarsInput,
  dollarsToCents,
  filtersToSearchParams,
  hasActiveCatalogFilters,
  parseCatalogFilters,
} from '../catalogParams'
import { useProducts } from '../hooks'

function SearchFilter({
  initialValue,
  onDebouncedChange,
}: {
  initialValue: string
  onDebouncedChange: (value: string) => void
}) {
  const [value, setValue] = useState(initialValue)
  const debounced = useDebouncedValue(value, 350)

  useEffect(() => {
    onDebouncedChange(debounced.trim())
  }, [debounced, onDebouncedChange])

  return (
    <Input
      label="Search products"
      type="search"
      placeholder="Search by name or SKU…"
      autoComplete="off"
      maxLength={100}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      trailing={
        value ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setValue('')}
            className="inline-flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-sand hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : (
          <Search className="mr-3 size-4.5 text-muted" aria-hidden="true" />
        )
      }
    />
  )
}

function PriceFilter({
  initialMinCents,
  initialMaxCents,
  onApply,
}: {
  initialMinCents: number | undefined
  initialMaxCents: number | undefined
  onApply: (minCents: number | undefined, maxCents: number | undefined) => void
}) {
  const [minDraft, setMinDraft] = useState(centsToDollarsInput(initialMinCents))
  const [maxDraft, setMaxDraft] = useState(centsToDollarsInput(initialMaxCents))
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const min = dollarsToCents(minDraft)
    const max = dollarsToCents(maxDraft)

    if (min === null || max === null) {
      setError('Enter prices as positive numbers with up to two decimals.')
      return
    }

    if (min !== undefined && max !== undefined && min > max) {
      setError('The minimum price cannot be higher than the maximum price.')
      return
    }

    setError(null)
    onApply(min, max)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-1.5">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
        <Input
          label="Min price ($)"
          type="text"
          inputMode="decimal"
          placeholder="0"
          value={minDraft}
          onChange={(event) => setMinDraft(event.target.value)}
          className="px-3"
        />
        <Input
          label="Max price ($)"
          type="text"
          inputMode="decimal"
          placeholder="Any"
          value={maxDraft}
          onChange={(event) => setMaxDraft(event.target.value)}
          className="px-3"
        />
        <Button
          type="submit"
          variant="outline"
          aria-label="Apply price range"
          title="Apply price range"
          className="h-12 w-12 shrink-0 px-0!"
        >
          <ArrowRight className="size-4.5" aria-hidden="true" />
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs leading-relaxed font-medium text-danger-700">
          {error}
        </p>
      ) : null}
    </form>
  )
}

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = parseCatalogFilters(searchParams)
  const categoriesQuery = useCategories()
  const productsQuery = useProducts(filters)

  const categories = categoriesQuery.data ?? []
  const activeCategory = categories.find((category) => category.slug === filters.category)
  const pageTitle = activeCategory?.name ?? 'The collection'
  useDocumentTitle(filters.category ? (activeCategory?.name ?? 'Shop') : 'Shop all products')

  const applyFilters = useCallback(
    (changes: Partial<ProductFilters>, options?: { replace?: boolean }) => {
      const next: ProductFilters = { ...filters, ...changes }

      if (!('page' in changes)) {
        next.page = undefined
      }

      setSearchParams(filtersToSearchParams(next), { replace: options?.replace ?? false })
    },
    [filters, setSearchParams],
  )

  const handleSearchChange = useCallback(
    (value: string) => {
      if (value === (filters.search ?? '')) {
        return
      }

      applyFilters({ search: value || undefined }, { replace: true })
    },
    [applyFilters, filters.search],
  )

  const handlePriceChange = useCallback(
    (minCents: number | undefined, maxCents: number | undefined) => {
      if (minCents === filters.min_price_cents && maxCents === filters.max_price_cents) {
        return
      }

      applyFilters({ min_price_cents: minCents, max_price_cents: maxCents }, { replace: true })
    },
    [applyFilters, filters.max_price_cents, filters.min_price_cents],
  )

  const handleCategoryChange = (value: string) => {
    applyFilters({ category: value || undefined })
  }

  const handleSortChange = (value: string) => {
    const sort = CATALOG_SORTS.find((option) => option.value === value)?.value ?? 'newest'
    applyFilters({ sort })
  }

  const clearFilters = () => {
    applyFilters({
      search: undefined,
      category: undefined,
      min_price_cents: undefined,
      max_price_cents: undefined,
      featured: undefined,
      sort: 'newest',
      page: undefined,
    })
  }

  const handlePageChange = (page: number) => {
    applyFilters({ page }, { replace: true })
    scrollToTop()
  }

  const activeFilters = hasActiveCatalogFilters(filters)
  const products = productsQuery.data?.data ?? []
  const meta = productsQuery.data?.meta

  const categoryChip = activeCategory?.name ?? (filters.category ? filters.category : undefined)

  const priceChip = (() => {
    const min = filters.min_price_cents
    const max = filters.max_price_cents
    if (min === undefined && max === undefined) {
      return undefined
    }
    if (min !== undefined && max !== undefined) {
      return `${formatMoney(min)} – ${formatMoney(max)}`
    }
    if (min !== undefined) {
      return `From ${formatMoney(min)}`
    }
    return `Up to ${formatMoney(max ?? 0)}`
  })()

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
      <div className="max-w-3xl">
        <p className="text-[0.7rem] font-bold tracking-[0.18em] text-clay-700 uppercase">
          Shop Veyra
        </p>
        <h1 className="mt-2 font-display text-4xl leading-[1.05] font-medium tracking-tight text-ink sm:text-5xl">
          {pageTitle}
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
          Useful, tactile pieces for the home — search by name or SKU, narrow by room, or set a
          price range to find your next everyday favourite.
        </p>
      </div>

      <div className="mt-8 rounded-3xl border border-line bg-surface p-4 shadow-[0_24px_60px_-48px_rgba(23,22,20,0.35)] sm:p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Refine the collection
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-12 xl:items-start">
          <div className="md:col-span-2 xl:col-span-4">
            <SearchFilter
              key={filters.search ?? '__all__'}
              initialValue={filters.search ?? ''}
              onDebouncedChange={handleSearchChange}
            />
          </div>

          <Select
            label="Category"
            containerClassName="xl:col-span-3"
            value={filters.category ?? ''}
            onChange={(event) => handleCategoryChange(event.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.slug}>
                {category.name}
              </option>
            ))}
          </Select>

          <Select
            label="Sort by"
            containerClassName="xl:col-span-2"
            value={filters.sort ?? 'newest'}
            onChange={(event) => handleSortChange(event.target.value)}
          >
            {CATALOG_SORTS.map((sort) => (
              <option key={sort.value} value={sort.value}>
                {sort.label}
              </option>
            ))}
          </Select>

          <div className="md:col-span-2 xl:col-span-3">
            <PriceFilter
              key={`${filters.min_price_cents ?? ''}:${filters.max_price_cents ?? ''}`}
              initialMinCents={filters.min_price_cents}
              initialMaxCents={filters.max_price_cents}
              onApply={handlePriceChange}
            />
          </div>
        </div>

        {categoriesQuery.isError ? (
          <Alert tone="warning" className="mt-4">
            Categories could not be loaded, so the category menu is limited.{' '}
            <button
              type="button"
              onClick={() => void categoriesQuery.refetch()}
              className="font-semibold underline underline-offset-2"
            >
              Try again
            </button>
          </Alert>
        ) : null}

        {activeFilters ? (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <span className="mr-1 text-xs font-semibold tracking-wide text-muted uppercase">
              Active
            </span>
            {filters.search ? (
              <FilterChip
                label={`Search: “${filters.search}”`}
                onRemove={() => applyFilters({ search: undefined }, { replace: true })}
              />
            ) : null}
            {categoryChip ? (
              <FilterChip
                label={`Category: ${categoryChip}`}
                onRemove={() => applyFilters({ category: undefined })}
              />
            ) : null}
            {filters.featured ? (
              <FilterChip
                label="Featured only"
                onRemove={() => applyFilters({ featured: undefined })}
              />
            ) : null}
            {priceChip ? (
              <FilterChip
                label={`Price: ${priceChip}`}
                onRemove={() =>
                  applyFilters(
                    { min_price_cents: undefined, max_price_cents: undefined },
                    { replace: true },
                  )
                }
              />
            ) : null}
            <button
              type="button"
              onClick={clearFilters}
              className="ml-1 inline-flex min-h-9 items-center rounded-full px-2.5 text-xs font-semibold text-accent-700 underline decoration-accent-700/30 underline-offset-2 transition-colors hover:decoration-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              Clear all
            </button>
          </div>
        ) : null}
      </div>

      <section
        aria-labelledby="catalog-results-heading"
        className="mt-9"
        aria-busy={productsQuery.isFetching}
      >
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h2 id="catalog-results-heading" className="text-sm font-semibold text-ink">
            {meta
              ? `Showing ${meta.from ?? 0}–${meta.to ?? 0} of ${meta.total} ${
                  meta.total === 1 ? 'piece' : 'pieces'
                }`
              : 'Products'}
          </h2>
          {productsQuery.isFetching && !productsQuery.isPending ? (
            <span role="status" className="text-xs font-medium text-muted">
              Updating results…
            </span>
          ) : null}
        </div>

        {productsQuery.isPending ? (
          <ProductGridSkeleton count={8} />
        ) : productsQuery.isError ? (
          <ErrorState
            title="We could not load the collection"
            message="Something went wrong while fetching products. Check your connection and try again."
            onRetry={() => void productsQuery.refetch()}
          />
        ) : products.length === 0 ? (
          <EmptyState
            icon={<PackageOpen className="size-7" />}
            title="No pieces match those filters"
            description="Try widening your price range, choosing another category, or clearing your search."
            action={
              activeFilters ? (
                <Button variant="outline" onClick={clearFilters}>
                  Clear all filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <ProductGrid products={products} />
            {meta ? (
              <Pagination
                page={meta.current_page}
                lastPage={meta.last_page}
                onPageChange={handlePageChange}
                className="mt-12"
              />
            ) : null}
          </>
        )}
      </section>
    </div>
  )
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas py-1 pr-1 pl-3 text-xs font-medium text-ink-soft">
      {label}
      <button
        type="button"
        aria-label={`Remove filter ${label}`}
        onClick={onRemove}
        className="inline-flex size-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-sand hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </span>
  )
}
