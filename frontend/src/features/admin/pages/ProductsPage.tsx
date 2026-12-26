import { Package, PackageOpen, Plus, Trash2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ProductImage } from '../../../components/product/ProductImage'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { buttonClasses } from '../../../components/ui/buttonClasses'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { Pagination } from '../../../components/ui/Pagination'
import { Select } from '../../../components/ui/Select'
import { Skeleton } from '../../../components/ui/Skeleton'
import { useToast } from '../../../components/ui/useToast'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import { formatMoney } from '../../../lib/format'
import type {
  AdminProductFilters,
  AdminProductSort,
  AdminProductStatus,
  AdminStockFilter,
  Product,
} from '../../../lib/types'
import { scrollToTop } from '../../../lib/utils'
import { ActiveStatusBadge, FeaturedBadge, StockStatusBadge } from '../components/AdminBadge'
import { AdminPageHeader } from '../components/AdminPageHeader'
import { AdminSearchInput } from '../components/AdminSearchInput'
import { useAdminCategoryOptions, useAdminProducts, useDeleteAdminProduct } from '../hooks'
import {
  ADMIN_PRODUCT_SORTS,
  ADMIN_PRODUCT_STATUSES,
  ADMIN_STOCK_FILTERS,
  adminProductFiltersToSearchParams,
  hasActiveAdminProductFilters,
  parseAdminProductFilters,
} from '../params'

function ProductsSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">Loading products…</span>
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <Skeleton className="size-12 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="hidden h-4 w-20 sm:block" />
          <Skeleton className="hidden h-4 w-16 md:block" />
        </div>
      ))}
    </div>
  )
}

export function ProductsPage() {
  useDocumentTitle('Products')
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = parseAdminProductFilters(searchParams)
  const productsQuery = useAdminProducts(filters)
  const categoriesQuery = useAdminCategoryOptions()
  const deleteProduct = useDeleteAdminProduct()
  const { notify } = useToast()

  const [productToDelete, setProductToDelete] = useState<Product | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const categories = categoriesQuery.data?.data ?? []
  const products = productsQuery.data?.data ?? []
  const meta = productsQuery.data?.meta
  const activeFilters = hasActiveAdminProductFilters(filters)

  const applyFilters = useCallback(
    (changes: Partial<AdminProductFilters>, options?: { replace?: boolean }) => {
      const next: AdminProductFilters = { ...filters, ...changes }

      if (!('page' in changes)) {
        next.page = undefined
      }

      setSearchParams(adminProductFiltersToSearchParams(next), {
        replace: options?.replace ?? false,
      })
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

  const clearFilters = () => {
    applyFilters({
      search: undefined,
      category_id: undefined,
      status: 'all',
      stock: undefined,
      sort: 'newest',
      page: undefined,
    })
  }

  const handlePageChange = (page: number) => {
    applyFilters({ page }, { replace: true })
    scrollToTop()
  }

  const openDeleteDialog = (product: Product) => {
    setDeleteError(null)
    setProductToDelete(product)
  }

  const closeDeleteDialog = () => {
    if (!deleteProduct.isPending) {
      setProductToDelete(null)
      setDeleteError(null)
    }
  }

  const confirmDelete = () => {
    if (!productToDelete) {
      return
    }

    const product = productToDelete
    setDeleteError(null)

    deleteProduct.mutate(product.id, {
      onSuccess: () => {
        notify({
          tone: 'success',
          title: 'Product deleted',
          message: `"${product.name}" has been removed from the catalog.`,
        })
        setProductToDelete(null)
        setDeleteError(null)

        if (products.length === 1 && (filters.page ?? 1) > 1) {
          applyFilters({ page: (filters.page ?? 1) - 1 }, { replace: true })
        }
      },
      onError: (error) => {
        setDeleteError(
          isApiError(error)
            ? error.message
            : 'We could not delete this product right now. Please try again.',
        )
      },
    })
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Catalog"
        title="Products"
        description="Create, edit, and retire the pieces in the Veyra collection."
        actions={
          <Link to="/admin/products/new" className={buttonClasses()}>
            <Plus className="size-4" aria-hidden="true" />
            Add product
          </Link>
        }
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-12 xl:items-start">
          <div className="md:col-span-2 xl:col-span-4">
            <AdminSearchInput
              label="Search products"
              value={filters.search ?? ''}
              onDebouncedChange={handleSearchChange}
              placeholder="Search by name or SKU…"
            />
          </div>

          <Select
            label="Category"
            containerClassName="xl:col-span-2"
            value={filters.category_id !== undefined ? String(filters.category_id) : ''}
            onChange={(event) => {
              const value = event.target.value
              applyFilters({ category_id: value === '' ? undefined : Number(value) })
            }}
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>

          <Select
            label="Status"
            containerClassName="xl:col-span-2"
            value={filters.status ?? 'all'}
            onChange={(event) => applyFilters({ status: event.target.value as AdminProductStatus })}
          >
            {ADMIN_PRODUCT_STATUSES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>

          <Select
            label="Stock"
            containerClassName="xl:col-span-2"
            value={filters.stock ?? ''}
            onChange={(event) =>
              applyFilters({
                stock:
                  event.target.value === '' ? undefined : (event.target.value as AdminStockFilter),
              })
            }
          >
            <option value="">All stock levels</option>
            {ADMIN_STOCK_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>

          <Select
            label="Sort by"
            containerClassName="xl:col-span-2"
            value={filters.sort ?? 'newest'}
            onChange={(event) => applyFilters({ sort: event.target.value as AdminProductSort })}
          >
            {ADMIN_PRODUCT_SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>

        {categoriesQuery.isError ? (
          <Alert tone="warning" className="mt-4">
            Categories could not be loaded, so the category filter is unavailable.{' '}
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
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
            <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Filters active
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="ml-auto inline-flex min-h-9 items-center rounded-full px-2.5 text-xs font-semibold text-accent-700 underline decoration-accent-700/30 underline-offset-2 transition-colors hover:decoration-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              Clear filters
            </button>
          </div>
        ) : null}
      </div>

      <section aria-labelledby="admin-products-heading" aria-busy={productsQuery.isFetching}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="admin-products-heading" className="text-sm font-semibold text-ink">
            {meta
              ? `Showing ${meta.from ?? 0}–${meta.to ?? 0} of ${meta.total} ${
                  meta.total === 1 ? 'product' : 'products'
                }`
              : 'Products'}
          </h2>
          {productsQuery.isFetching && !productsQuery.isPending ? (
            <span role="status" className="text-xs font-medium text-slate-500">
              Updating products…
            </span>
          ) : null}
        </div>

        {productsQuery.isPending ? (
          <ProductsSkeleton />
        ) : productsQuery.isError ? (
          <ErrorState
            title="We could not load products"
            message={
              isApiError(productsQuery.error)
                ? productsQuery.error.message
                : 'Something went wrong while fetching products. Please try again.'
            }
            onRetry={() => void productsQuery.refetch()}
          />
        ) : products.length === 0 ? (
          (filters.page ?? 1) > 1 ? (
            <EmptyState
              icon={<PackageOpen className="size-7" />}
              title="No products on this page"
              description="You have reached past the end of the product list."
              action={<Button onClick={() => handlePageChange(1)}>Back to page 1</Button>}
            />
          ) : activeFilters ? (
            <EmptyState
              icon={<PackageOpen className="size-7" />}
              title="No products match these filters"
              description="Try a different search, category, status, or stock level, or clear the filters to see everything."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Package className="size-7" />}
              title="No products yet"
              description="Add your first product to start building the Veyra catalog."
              action={
                <Link to="/admin/products/new" className={buttonClasses()}>
                  <Plus className="size-4" aria-hidden="true" />
                  Add product
                </Link>
              }
            />
          )
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <caption className="sr-only">Products in the admin catalog</caption>
                  <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                    <tr>
                      <th scope="col" className="px-5 py-3 font-semibold">
                        Product
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Category
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Price
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Inventory
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="px-5 py-3 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.map((product) => (
                      <tr
                        key={product.id}
                        className="align-middle transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <ProductImage
                              src={product.primary_image_url}
                              alt=""
                              categorySlug={product.category.slug}
                              categoryName={product.category.name}
                              className="size-12 shrink-0 rounded-xl border border-slate-200"
                              compactPlaceholder
                            />
                            <div className="min-w-0">
                              <Link
                                to={`/admin/products/${product.id}/edit`}
                                className="block max-w-[18rem] truncate font-semibold text-ink transition-colors hover:text-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                              >
                                {product.name}
                              </Link>
                              <p className="mt-0.5 text-xs text-slate-500">SKU {product.sku}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">{product.category.name}</td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-ink tabular-nums">
                            {formatMoney(product.price_cents, product.currency)}
                          </p>
                          {product.compare_at_price_cents !== null ? (
                            <p className="mt-0.5 text-xs text-slate-500 line-through tabular-nums">
                              {formatMoney(product.compare_at_price_cents, product.currency)}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5">
                          <StockStatusBadge quantity={product.stock_quantity} />
                          <p className="mt-1 text-xs text-slate-500 tabular-nums">
                            {product.stock_quantity} in stock
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <ActiveStatusBadge active={product.is_active} />
                            {product.is_featured ? <FeaturedBadge /> : null}
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              to={`/admin/products/${product.id}/edit`}
                              aria-label={`Edit ${product.name}`}
                              className={buttonClasses({ variant: 'outline', size: 'sm' })}
                            >
                              Edit
                            </Link>
                            <Button
                              variant="danger-outline"
                              size="sm"
                              aria-label={`Delete ${product.name}`}
                              onClick={() => openDeleteDialog(product)}
                              className="px-3"
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {meta ? (
              <Pagination
                page={meta.current_page}
                lastPage={meta.last_page}
                onPageChange={handlePageChange}
                ariaLabel="Admin product pages"
                className="mt-8"
              />
            ) : null}
          </>
        )}
      </section>

      <ConfirmDialog
        open={productToDelete !== null}
        title="Delete this product?"
        description={
          productToDelete
            ? `"${productToDelete.name}" will be removed from the catalog along with its images. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete product"
        cancelLabel="Keep product"
        loadingLabel="Deleting product…"
        onConfirm={confirmDelete}
        onCancel={closeDeleteDialog}
        isLoading={deleteProduct.isPending}
        error={deleteError}
      />
    </div>
  )
}
