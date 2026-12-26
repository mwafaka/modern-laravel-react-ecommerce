import { ArrowRight, PackageOpen } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { OrderStatusBadge, PaymentStatusBadge } from '../../../components/order/OrderStatusBadge'
import { Button } from '../../../components/ui/Button'
import { buttonClasses } from '../../../components/ui/buttonClasses'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { Pagination } from '../../../components/ui/Pagination'
import { Skeleton } from '../../../components/ui/Skeleton'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import { formatDateTime, formatMoney, formatQuantity } from '../../../lib/format'
import { scrollToTop } from '../../../lib/utils'
import { useOrders } from '../hooks'

function OrdersSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <span className="sr-only">Loading your orders…</span>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex-1 space-y-3">
              <Skeleton className="h-6 w-28 rounded-full" />
              <Skeleton className="h-7 w-52" />
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-4 w-32" />
            </div>
            <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-11 w-32 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function OrderHistoryPage() {
  useDocumentTitle('Your orders')
  const [searchParams, setSearchParams] = useSearchParams()
  const rawPage = Number.parseInt(searchParams.get('page') ?? '1', 10)
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1
  const ordersQuery = useOrders(page)

  const orders = ordersQuery.data?.data ?? []
  const meta = ordersQuery.data?.meta

  const goToPage = (nextPage: number) => {
    setSearchParams(nextPage > 1 ? { page: String(nextPage) } : {})
    scrollToTop()
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-[0.7rem] font-bold tracking-[0.18em] text-clay-700 uppercase">
          Your account
        </p>
        <h1 className="mt-2 font-display text-4xl font-medium tracking-tight text-ink sm:text-5xl">
          Your orders
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
          Follow every order from our studio to your door, review what you bought, or cancel a
          pending order.
        </p>
      </div>

      <div className="mt-8">
        {ordersQuery.isPending ? (
          <OrdersSkeleton />
        ) : ordersQuery.isError ? (
          <ErrorState
            title="We could not load your orders"
            message={
              isApiError(ordersQuery.error)
                ? ordersQuery.error.message
                : 'Something went wrong while fetching your orders. Please try again.'
            }
            onRetry={() => void ordersQuery.refetch()}
          />
        ) : orders.length === 0 ? (
          page > 1 ? (
            <EmptyState
              icon={<PackageOpen className="size-7" />}
              title="No orders on this page"
              description="You have reached past the end of your order history."
              action={<Button onClick={() => goToPage(1)}>Back to your orders</Button>}
            />
          ) : (
            <EmptyState
              icon={<PackageOpen className="size-7" />}
              title="No orders yet"
              description="When you place your first order, it will appear here so you can follow it all the way to your door."
              action={
                <Link to="/products" className={buttonClasses({ size: 'lg' })}>
                  Start shopping
                  <ArrowRight className="size-4.5" aria-hidden="true" />
                </Link>
              }
            />
          )
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-ink">
                {meta
                  ? `${meta.total} ${meta.total === 1 ? 'order' : 'orders'}`
                  : formatQuantity(orders.length, 'order')}
              </p>
              {ordersQuery.isFetching && !ordersQuery.isPending ? (
                <span role="status" className="text-xs font-medium text-muted">
                  Updating orders…
                </span>
              ) : null}
            </div>

            <ul className="space-y-4">
              {orders.map((order) => (
                <li key={order.id}>
                  <article className="rounded-3xl border border-line bg-surface p-5 shadow-[0_24px_60px_-52px_rgba(23,22,20,0.35)] transition-colors hover:border-ink/20 sm:p-6">
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <OrderStatusBadge status={order.status} />
                          <PaymentStatusBadge
                            status={order.payment_status}
                            orderStatus={order.status}
                          />
                        </div>
                        <h2 className="mt-3 font-display text-2xl leading-tight font-medium tracking-tight text-ink">
                          <Link
                            to={`/account/orders/${order.id}`}
                            className="rounded-sm transition-colors hover:text-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                          >
                            {order.order_number}
                          </Link>
                        </h2>
                        <p className="mt-1.5 text-sm text-muted">
                          Placed {formatDateTime(order.placed_at)}
                        </p>
                        <p className="mt-3 text-sm text-ink-soft">
                          {formatQuantity(order.total_quantity, 'item')} ·{' '}
                          {order.payment_method === 'cod'
                            ? 'Cash on delivery'
                            : order.payment_method}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-4 border-t border-line pt-4 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                        <p className="font-display text-2xl font-semibold tracking-tight text-ink tabular-nums">
                          {formatMoney(order.total_cents, order.currency)}
                        </p>
                        <Link
                          to={`/account/orders/${order.id}`}
                          className={buttonClasses({
                            variant: 'outline',
                            size: 'sm',
                            className: 'shrink-0',
                          })}
                        >
                          View order
                          <ArrowRight className="size-4" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ul>

            {meta ? (
              <Pagination
                page={meta.current_page}
                lastPage={meta.last_page}
                onPageChange={goToPage}
                ariaLabel="Order history pages"
                className="mt-10"
              />
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}
