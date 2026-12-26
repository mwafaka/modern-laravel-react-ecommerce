import { Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '../../../components/ui/Button'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { Pagination } from '../../../components/ui/Pagination'
import { Select } from '../../../components/ui/Select'
import { Skeleton } from '../../../components/ui/Skeleton'
import { useToast } from '../../../components/ui/useToast'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import { formatDate, formatQuantity } from '../../../lib/format'
import type { AdminCategoryFilters, AdminCategorySort, Category } from '../../../lib/types'
import { scrollToTop } from '../../../lib/utils'
import { AdminPageHeader } from '../components/AdminPageHeader'
import { AdminSearchInput } from '../components/AdminSearchInput'
import { CategoryFormModal } from '../components/CategoryFormModal'
import { useAdminCategories, useDeleteAdminCategory } from '../hooks'
import {
  ADMIN_CATEGORY_SORTS,
  adminCategoryFiltersToSearchParams,
  parseAdminCategoryFilters,
} from '../params'

function CategoriesSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">Loading categories…</span>
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <Skeleton className="size-10 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
          <Skeleton className="hidden h-4 w-16 sm:block" />
        </div>
      ))}
    </div>
  )
}

export function CategoriesPage() {
  useDocumentTitle('Categories')
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = parseAdminCategoryFilters(searchParams)
  const categoriesQuery = useAdminCategories(filters)
  const deleteCategory = useDeleteAdminCategory()
  const { notify } = useToast()

  const [formCategory, setFormCategory] = useState<Category | null | undefined>(undefined)
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const categories = categoriesQuery.data?.data ?? []
  const meta = categoriesQuery.data?.meta
  const hasFilters = Boolean(filters.search)

  const applyFilters = useCallback(
    (changes: Partial<AdminCategoryFilters>, options?: { replace?: boolean }) => {
      const next: AdminCategoryFilters = { ...filters, ...changes }

      if (!('page' in changes)) {
        next.page = undefined
      }

      setSearchParams(adminCategoryFiltersToSearchParams(next), {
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

  const handlePageChange = (page: number) => {
    applyFilters({ page }, { replace: true })
    scrollToTop()
  }

  const clearSearch = () => {
    applyFilters({ search: undefined })
  }

  const openDeleteDialog = (category: Category) => {
    setDeleteError(null)
    setCategoryToDelete(category)
  }

  const closeDeleteDialog = () => {
    if (!deleteCategory.isPending) {
      setCategoryToDelete(null)
      setDeleteError(null)
    }
  }

  const confirmDelete = () => {
    if (!categoryToDelete) {
      return
    }

    const category = categoryToDelete
    setDeleteError(null)

    deleteCategory.mutate(category.id, {
      onSuccess: () => {
        notify({
          tone: 'success',
          title: 'Category deleted',
          message: `"${category.name}" has been removed.`,
        })
        setCategoryToDelete(null)
        setDeleteError(null)

        if (categories.length === 1 && (filters.page ?? 1) > 1) {
          applyFilters({ page: (filters.page ?? 1) - 1 }, { replace: true })
        }
      },
      onError: (error) => {
        setDeleteError(
          isApiError(error)
            ? error.message
            : 'We could not delete this category right now. Please try again.',
        )
      },
    })
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Catalog"
        title="Categories"
        description="Organize products into collections that help customers browse the storefront."
        actions={
          <Button onClick={() => setFormCategory(null)}>
            <Plus className="size-4" aria-hidden="true" />
            Add category
          </Button>
        }
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px] md:items-start">
          <AdminSearchInput
            label="Search categories"
            value={filters.search ?? ''}
            onDebouncedChange={handleSearchChange}
            placeholder="Search by category name…"
          />

          <Select
            label="Sort by"
            value={filters.sort ?? 'name_asc'}
            onChange={(event) => applyFilters({ sort: event.target.value as AdminCategorySort })}
          >
            {ADMIN_CATEGORY_SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <section aria-labelledby="admin-categories-heading" aria-busy={categoriesQuery.isFetching}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="admin-categories-heading" className="text-sm font-semibold text-ink">
            {meta
              ? `Showing ${meta.from ?? 0}–${meta.to ?? 0} of ${meta.total} ${
                  meta.total === 1 ? 'category' : 'categories'
                }`
              : 'Categories'}
          </h2>
          {categoriesQuery.isFetching && !categoriesQuery.isPending ? (
            <span role="status" className="text-xs font-medium text-slate-500">
              Updating categories…
            </span>
          ) : null}
        </div>

        {categoriesQuery.isPending ? (
          <CategoriesSkeleton />
        ) : categoriesQuery.isError ? (
          <ErrorState
            title="We could not load categories"
            message={
              isApiError(categoriesQuery.error)
                ? categoriesQuery.error.message
                : 'Something went wrong while fetching categories. Please try again.'
            }
            onRetry={() => void categoriesQuery.refetch()}
          />
        ) : categories.length === 0 ? (
          (filters.page ?? 1) > 1 ? (
            <EmptyState
              icon={<Tags className="size-7" />}
              title="No categories on this page"
              description="You have reached past the end of the category list."
              action={<Button onClick={() => handlePageChange(1)}>Back to page 1</Button>}
            />
          ) : hasFilters ? (
            <EmptyState
              icon={<Tags className="size-7" />}
              title="No categories match that search"
              description="Try a shorter or different name, or clear the search to see every category."
              action={
                <Button variant="outline" onClick={clearSearch}>
                  Clear search
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Tags className="size-7" />}
              title="No categories yet"
              description="Create your first category to organize products on the storefront."
              action={
                <Button onClick={() => setFormCategory(null)}>
                  <Plus className="size-4" aria-hidden="true" />
                  Add category
                </Button>
              }
            />
          )
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <caption className="sr-only">Product categories</caption>
                  <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                    <tr>
                      <th scope="col" className="px-5 py-3 font-semibold">
                        Category
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Products
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Last updated
                      </th>
                      <th scope="col" className="px-5 py-3 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {categories.map((category) => (
                      <tr
                        key={category.id}
                        className="align-middle transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                              <Tags className="size-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-ink">{category.name}</p>
                              <p className="mt-0.5 font-mono text-xs text-slate-500">
                                /{category.slug}
                              </p>
                              {category.description ? (
                                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                                  {category.description}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-semibold text-ink tabular-nums">
                            {category.products_count}
                          </span>
                          <p className="text-xs text-slate-500">
                            {formatQuantity(category.products_count, 'product')}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-slate-600 tabular-nums">
                          {formatDate(category.updated_at)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label={`Edit ${category.name}`}
                              onClick={() => setFormCategory(category)}
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                              Edit
                            </Button>
                            <Button
                              variant="danger-outline"
                              size="sm"
                              aria-label={`Delete ${category.name}`}
                              onClick={() => openDeleteDialog(category)}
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
                ariaLabel="Admin category pages"
                className="mt-8"
              />
            ) : null}
          </>
        )}
      </section>

      {formCategory !== undefined ? (
        <CategoryFormModal
          key={formCategory ? `edit-${formCategory.id}` : 'create'}
          category={formCategory}
          onClose={() => setFormCategory(undefined)}
          onSaved={() => setFormCategory(undefined)}
        />
      ) : null}

      <ConfirmDialog
        open={categoryToDelete !== null}
        title="Delete this category?"
        description={
          categoryToDelete
            ? categoryToDelete.products_count > 0
              ? `"${categoryToDelete.name}" is still used by ${formatQuantity(
                  categoryToDelete.products_count,
                  'product',
                )}. Move or remove those products before deleting the category.`
              : `"${categoryToDelete.name}" will be removed from the catalog. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete category"
        cancelLabel="Keep category"
        loadingLabel="Deleting category…"
        onConfirm={confirmDelete}
        onCancel={closeDeleteDialog}
        isLoading={deleteCategory.isPending}
        error={deleteError}
      />
    </div>
  )
}
