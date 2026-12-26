import { ArrowRight, ClipboardList } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { OrderStatusBadge, PaymentStatusBadge } from '../../../components/order/OrderStatusBadge'
import { Button } from '../../../components/ui/Button'
import { buttonClasses } from '../../../components/ui/buttonClasses'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { Input } from '../../../components/ui/Input'
import { Pagination } from '../../../components/ui/Pagination'
import { Select } from '../../../components/ui/Select'
import { Skeleton } from '../../../components/ui/Skeleton'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import { formatDateTime, formatMoney, formatQuantity } from '../../../lib/format'
import type {
  AdminOrderFilters,
  AdminOrderSort,
  OrderStatus,
  PaymentStatus,
} from '../../../lib/types'
import { scrollToTop } from '../../../lib/utils'
import { AdminPageHeader } from '../components/AdminPageHeader'
import { AdminSearchInput } from '../components/AdminSearchInput'
import { useAdminOrders } from '../hooks'
import {
  ADMIN_ORDER_SORTS,
  ADMIN_ORDER_STATUSES,
  ADMIN_PAYMENT_STATUSES,
  adminOrderFiltersToSearchParams,
  hasActiveAdminOrderFilters,
  parseAdminOrderFilters,
} from '../params'

function OrdersSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">Loading orders…</span>
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="hidden size-10 rounded-full sm:block" />
        </div>
      ))}
    </div>
  )
}

export function OrdersPage() {
  useDocumentTitle('Orders')
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = parseAdminOrderFilters(searchParams)
  const ordersQuery = useAdminOrders(filters)
  const [dateError, setDateError] = useState<string | null>(null)

  const orders = ordersQuery.data?.data ?? []
  const meta = ordersQuery.data?.meta
  const activeFilters = hasActiveAdminOrderFilters(filters)

  const applyFilters = useCallback(
    (changes: Partial<AdminOrderFilters>, options?: { replace?: boolean }) => {
      const next: AdminOrderFilters = { ...filters, ...changes }

      if (!('page' in changes)) {
        next.page = undefined
      }

      setSearchParams(adminOrderFiltersToSearchParams(next), {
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

  const handleDateChange = (key: 'from' | 'to', value: string) => {
    const nextFrom = key === 'from' ? value || undefined : filters.from
    const nextTo = key === 'to' ? value || undefined : filters.to

    if (nextFrom && nextTo && nextFrom > nextTo) {
      setDateError('The end date must be on or after the start date. Adjust the end date first.')
      return
    }

    setDateError(null)
    applyFilters({ [key]: value || undefined })
  }

  const clearFilters = () => {
    setDateError(null)
    applyFilters({
      search: undefined,
      status: undefined,
      payment_status: undefined,
      from: undefined,
      to: undefined,
      sort: 'newest',
      page: undefined,
    })
  }

  const handlePageChange = (page: number) => {
    applyFilters({ page }, { replace: true })
    scrollToTop()
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Fulfilment"
        title="Orders"
        description="Review every order, follow cash-on-delivery fulfilment, and keep customers updated."
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:items-start">
          <AdminSearchInput
            label="Search orders"
            value={filters.search ?? ''}
            onDebouncedChange={handleSearchChange}
            placeholder="Order number, customer name, or email…"
          />

          <Select
            label="Order status"
            value={filters.status ?? ''}
            onChange={(event) =>
              applyFilters({
                status: event.target.value === '' ? undefined : (event.target.value as OrderStatus),
              })
            }
          >
            <option value="">All statuses</option>
            {ADMIN_ORDER_STATUSES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>

          <Select
            label="Payment"
            value={filters.payment_status ?? ''}
            onChange={(event) =>
              applyFilters({
                payment_status:
                  event.target.value === '' ? undefined : (event.target.value as PaymentStatus),
              })
            }
          >
            <option value="">All payments</option>
            {ADMIN_PAYMENT_STATUSES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>

          <Select
            label="Sort by"
            value={filters.sort ?? 'newest'}
            onChange={(event) => applyFilters({ sort: event.target.value as AdminOrderSort })}
          >
            {ADMIN_ORDER_SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>

        <div className="mt-4 grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2 xl:grid-cols-[repeat(2,minmax(0,220px))_1fr] xl:items-end">
          <Input
            label="From date"
            type="date"
            value={filters.from ?? ''}
            onChange={(event) => handleDateChange('from', event.target.value)}
            aria-invalid={dateError ? true : undefined}
          />
          <Input
            label="To date"
            type="date"
            value={filters.to ?? ''}
            onChange={(event) => handleDateChange('to', event.target.value)}
            aria-invalid={dateError ? true : undefined}
          />
          {activeFilters ? (
            <div className="flex flex-wrap items-center gap-2 xl:justify-end">
              <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Filters active
              </span>
              <Button variant="ghost" size="sm" onClick={clearFilters} className="px-3 text-xs">
                Clear filters
              </Button>
            </div>
          ) : null}
        </div>

        {dateError ? (
          <p role="alert" className="mt-3 text-sm font-medium text-danger-700">
            {dateError}
          </p>
        ) : null}
      </div>

      <section aria-labelledby="admin-orders-heading" aria-busy={ordersQuery.isFetching}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="admin-orders-heading" className="text-sm font-semibold text-ink">
            {meta
              ? `Showing ${meta.from ?? 0}–${meta.to ?? 0} of ${meta.total} ${
                  meta.total === 1 ? 'order' : 'orders'
                }`
              : 'Orders'}
          </h2>
          {ordersQuery.isFetching && !ordersQuery.isPending ? (
            <span role="status" className="text-xs font-medium text-slate-500">
              Updating orders…
            </span>
          ) : null}
        </div>

        {ordersQuery.isPending ? (
          <OrdersSkeleton />
        ) : ordersQuery.isError ? (
          <ErrorState
            title="We could not load orders"
            message={
              isApiError(ordersQuery.error)
                ? ordersQuery.error.message
                : 'Something went wrong while fetching orders. Please try again.'
            }
            onRetry={() => void ordersQuery.refetch()}
          />
        ) : orders.length === 0 ? (
          (filters.page ?? 1) > 1 ? (
            <EmptyState
              icon={<ClipboardList className="size-7" />}
              title="No orders on this page"
              description="You have reached past the end of the order list."
              action={<Button onClick={() => handlePageChange(1)}>Back to page 1</Button>}
            />
          ) : activeFilters ? (
            <EmptyState
              icon={<ClipboardList className="size-7" />}
              title="No orders match these filters"
              description="Try a different status, payment state, date range, or search term, or clear the filters to see every order."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<ClipboardList className="size-7" />}
              title="No orders yet"
              description="When customers check out, their orders will appear here for fulfilment."
            />
          )
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1040px] text-left text-sm">
                  <caption className="sr-only">Customer orders</caption>
                  <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                    <tr>
                      <th scope="col" className="px-5 py-3 font-semibold">
                        Order
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Customer
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Payment
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Items
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">
                        Total
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Placed
                      </th>
                      <th scope="col" className="px-5 py-3 text-right font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((order) => (
                      <tr
                        key={order.id}
                        className="align-middle transition-colors hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-3.5">
                          <Link
                            to={`/admin/orders/${order.id}`}
                            className="font-semibold text-ink underline decoration-slate-300 underline-offset-4 transition-colors hover:text-accent-700 hover:decoration-accent-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                          >
                            {order.order_number}
                          </Link>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-ink">{order.customer.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{order.customer.email}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <OrderStatusBadge status={order.status} />
                        </td>
                        <td className="px-4 py-3.5">
                          <PaymentStatusBadge
                            status={order.payment_status}
                            orderStatus={order.status}
                          />
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 tabular-nums">
                          {formatQuantity(order.total_quantity, 'item')}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-ink tabular-nums">
                          {formatMoney(order.total_cents, order.currency)}
                        </td>
                        <td className="px-4 py-3.5 text-xs whitespace-nowrap text-slate-600 tabular-nums">
                          {formatDateTime(order.placed_at)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Link
                            to={`/admin/orders/${order.id}`}
                            aria-label={`View order ${order.order_number}`}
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
                ariaLabel="Admin order pages"
                className="mt-8"
              />
            ) : null}
          </>
        )}
      </section>
    </div>
  )
}
