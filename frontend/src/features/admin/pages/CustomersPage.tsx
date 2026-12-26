import { ArrowRight, Users } from 'lucide-react'
import { useCallback } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button } from '../../../components/ui/Button'
import { buttonClasses } from '../../../components/ui/buttonClasses'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { Pagination } from '../../../components/ui/Pagination'
import { Select } from '../../../components/ui/Select'
import { Skeleton } from '../../../components/ui/Skeleton'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import { formatDateTime, formatMoney } from '../../../lib/format'
import type {
  AdminCustomerFilters,
  AdminCustomerSort,
  AdminCustomerStatus,
} from '../../../lib/types'
import { initials, scrollToTop } from '../../../lib/utils'
import { ActiveStatusBadge } from '../components/AdminBadge'
import { AdminPageHeader } from '../components/AdminPageHeader'
import { AdminSearchInput } from '../components/AdminSearchInput'
import { useAdminCustomers } from '../hooks'
import {
  ADMIN_CUSTOMER_SORTS,
  ADMIN_CUSTOMER_STATUSES,
  adminCustomerFiltersToSearchParams,
  hasActiveAdminCustomerFilters,
  parseAdminCustomerFilters,
} from '../params'

function CustomersSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">Loading customers…</span>
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
          <Skeleton className="hidden h-4 w-20 md:block" />
          <Skeleton className="hidden h-4 w-16 lg:block" />
        </div>
      ))}
    </div>
  )
}

export function CustomersPage() {
  useDocumentTitle('Customers')
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = parseAdminCustomerFilters(searchParams)
  const customersQuery = useAdminCustomers(filters)

  const customers = customersQuery.data?.data ?? []
  const meta = customersQuery.data?.meta
  const activeFilters = hasActiveAdminCustomerFilters(filters)

  const applyFilters = useCallback(
    (changes: Partial<AdminCustomerFilters>, options?: { replace?: boolean }) => {
      const next: AdminCustomerFilters = { ...filters, ...changes }

      if (!('page' in changes)) {
        next.page = undefined
      }

      setSearchParams(adminCustomerFiltersToSearchParams(next), {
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
    applyFilters({ search: undefined, status: undefined, sort: 'newest', page: undefined })
  }

  const handlePageChange = (page: number) => {
    applyFilters({ page }, { replace: true })
    scrollToTop()
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Community"
        title="Customers"
        description="See who shops with Veyra, review their order history, and manage account access."
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px_240px] md:items-start">
          <AdminSearchInput
            label="Search customers"
            value={filters.search ?? ''}
            onDebouncedChange={handleSearchChange}
            placeholder="Search by name or email…"
          />

          <Select
            label="Account status"
            value={filters.status ?? ''}
            onChange={(event) =>
              applyFilters({
                status:
                  event.target.value === ''
                    ? undefined
                    : (event.target.value as AdminCustomerStatus),
              })
            }
          >
            <option value="">All customers</option>
            {ADMIN_CUSTOMER_STATUSES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>

          <Select
            label="Sort by"
            value={filters.sort ?? 'newest'}
            onChange={(event) => applyFilters({ sort: event.target.value as AdminCustomerSort })}
          >
            {ADMIN_CUSTOMER_SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>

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

      <section aria-labelledby="admin-customers-heading" aria-busy={customersQuery.isFetching}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="admin-customers-heading" className="text-sm font-semibold text-ink">
            {meta
              ? `Showing ${meta.from ?? 0}–${meta.to ?? 0} of ${meta.total} ${
                  meta.total === 1 ? 'customer' : 'customers'
                }`
              : 'Customers'}
          </h2>
          {customersQuery.isFetching && !customersQuery.isPending ? (
            <span role="status" className="text-xs font-medium text-slate-500">
              Updating customers…
            </span>
          ) : null}
        </div>

        {customersQuery.isPending ? (
          <CustomersSkeleton />
        ) : customersQuery.isError ? (
          <ErrorState
            title="We could not load customers"
            message={
              isApiError(customersQuery.error)
                ? customersQuery.error.message
                : 'Something went wrong while fetching customers. Please try again.'
            }
            onRetry={() => void customersQuery.refetch()}
          />
        ) : customers.length === 0 ? (
          (filters.page ?? 1) > 1 ? (
            <EmptyState
              icon={<Users className="size-7" />}
              title="No customers on this page"
              description="You have reached past the end of the customer list."
              action={<Button onClick={() => handlePageChange(1)}>Back to page 1</Button>}
            />
          ) : activeFilters ? (
            <EmptyState
              icon={<Users className="size-7" />}
              title="No customers match these filters"
              description="Try a different name, email, or account status, or clear the filters to see every customer."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Users className="size-7" />}
              title="No customers yet"
              description="When shoppers create an account, they will appear here with their order history."
            />
          )
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <caption className="sr-only">Registered Veyra customers</caption>
                  <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                    <tr>
                      <th scope="col" className="px-5 py-3 font-semibold">
                        Customer
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">
                        Orders
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">
                        Total spent
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Last order
                      </th>
                      <th scope="col" className="px-5 py-3 text-right font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((customer) => (
                      <tr
                        key={customer.id}
                        className="align-middle transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span
                              aria-hidden="true"
                              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sand text-xs font-bold text-accent-800"
                            >
                              {initials(customer.name)}
                            </span>
                            <div className="min-w-0">
                              <Link
                                to={`/admin/customers/${customer.id}`}
                                className="block max-w-[16rem] truncate font-semibold text-ink underline decoration-slate-300 underline-offset-4 transition-colors hover:text-accent-700 hover:decoration-accent-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                              >
                                {customer.name}
                              </Link>
                              <p className="mt-0.5 max-w-[16rem] truncate text-xs text-slate-500">
                                {customer.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <ActiveStatusBadge active={customer.is_active} />
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-700 tabular-nums">
                          {customer.orders_count}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-ink tabular-nums">
                          {formatMoney(customer.total_spent_cents)}
                        </td>
                        <td className="px-4 py-3.5 text-xs whitespace-nowrap text-slate-600 tabular-nums">
                          {customer.last_order_at
                            ? formatDateTime(customer.last_order_at)
                            : 'No orders yet'}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Link
                            to={`/admin/customers/${customer.id}`}
                            aria-label={`View ${customer.name}`}
                            className={buttonClasses({ variant: 'outline', size: 'sm' })}
                          >
                            View
                            <ArrowRight className="size-3.5" aria-hidden="true" />
                          </Link>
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
                ariaLabel="Admin customer pages"
                className="mt-8"
              />
            ) : null}
          </>
        )}
      </section>
    </div>
  )
}
