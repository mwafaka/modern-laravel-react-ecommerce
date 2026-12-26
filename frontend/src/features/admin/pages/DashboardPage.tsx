import {
  ArrowRight,
  Clock,
  Package,
  PackageOpen,
  Receipt,
  ShoppingCart,
  TriangleAlert,
  Users,
  Wallet,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { OrderStatusBadge, PaymentStatusBadge } from '../../../components/order/OrderStatusBadge'
import { ErrorState } from '../../../components/ui/ErrorState'
import { Skeleton } from '../../../components/ui/Skeleton'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import { formatDate, formatDateTime, formatMoney, formatQuantity } from '../../../lib/format'
import type { DashboardMetrics } from '../../../lib/types'
import { cn } from '../../../lib/utils'
import { StockStatusBadge } from '../components/AdminBadge'
import { AdminPageHeader } from '../components/AdminPageHeader'
import { SalesChart } from '../components/SalesChart'
import { StatCard } from '../components/StatCard'
import { useAdminDashboard } from '../hooks'
import { DASHBOARD_PERIODS, parseDashboardPeriod, type DashboardPeriod } from '../params'

function formatCount(value: number): string {
  return new Intl.NumberFormat('en-US').format(value)
}

function PeriodSelector({
  period,
  onChange,
}: {
  period: DashboardPeriod
  onChange: (period: DashboardPeriod) => void
}) {
  return (
    <div
      role="group"
      aria-label="Dashboard period"
      className="inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-sm"
    >
      {DASHBOARD_PERIODS.map((option) => {
        const active = option === period

        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option)}
            className={cn(
              'inline-flex min-h-10 items-center rounded-full px-3.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600',
              active
                ? 'bg-accent-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-ink',
            )}
          >
            {option} days
          </button>
        )
      })}
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading dashboard…</span>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="size-9 rounded-xl" />
            </div>
            <Skeleton className="mt-4 h-8 w-28" />
            <Skeleton className="mt-2 h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="mt-2 h-3.5 w-56" />
        <Skeleton className="mt-6 h-64 w-full rounded-2xl" />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  )
}

function PanelEmpty({ children }: { children: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
      {children}
    </div>
  )
}

function DashboardContent({ data }: { data: DashboardMetrics }) {
  const { summary } = data
  const currency = data.currency
  const periodLabel = `Last ${data.period} days`

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          label="Revenue"
          value={formatMoney(summary.revenue_cents, currency)}
          hint={`${periodLabel} · paid and COD orders`}
          icon={Wallet}
          tone="accent"
        />
        <StatCard
          label="Orders"
          value={formatCount(summary.orders_count)}
          hint={`${periodLabel} · excludes cancelled`}
          icon={ShoppingCart}
          to="/admin/orders"
        />
        <StatCard
          label="Avg. order value"
          value={formatMoney(summary.average_order_value_cents, currency)}
          hint={`Per order · ${periodLabel.toLowerCase()}`}
          icon={Receipt}
        />
        <StatCard
          label="Pending orders"
          value={formatCount(summary.pending_orders_count)}
          hint={
            summary.pending_orders_count > 0
              ? 'Waiting to be accepted'
              : 'Nothing waiting right now'
          }
          icon={Clock}
          tone={summary.pending_orders_count > 0 ? 'warning' : 'default'}
          to="/admin/orders?status=pending"
        />
        <StatCard
          label="Customers"
          value={formatCount(summary.customers_count)}
          hint="Customer accounts"
          icon={Users}
          to="/admin/customers"
        />
        <StatCard
          label="Low stock"
          value={formatCount(summary.low_stock_products_count)}
          hint="Active products at or below threshold"
          icon={TriangleAlert}
          tone={summary.low_stock_products_count > 0 ? 'warning' : 'default'}
          to="/admin/products?stock=low"
        />
      </div>

      <section
        aria-labelledby="sales-trend-heading"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 id="sales-trend-heading" className="text-lg font-bold tracking-tight text-ink">
              Sales trend
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Daily revenue across the last {data.period} days.
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-lg font-bold tracking-tight text-ink tabular-nums">
              {formatMoney(summary.revenue_cents, currency)}
            </p>
            <p className="text-xs text-slate-500">
              Updated {formatDateTime(data.generated_at)} · UTC
            </p>
          </div>
        </div>

        <div className="mt-6">
          <SalesChart points={data.sales_series} currency={currency} />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section
          aria-labelledby="top-products-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="top-products-heading" className="text-lg font-bold tracking-tight text-ink">
                Top products
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Best sellers by units during the last {data.period} days.
              </p>
            </div>
            <Link
              to="/admin/products"
              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-semibold text-accent-700 transition-colors hover:text-accent-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              Products
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          {data.top_products.length === 0 ? (
            <div className="mt-5">
              <PanelEmpty>No products were sold in this period.</PanelEmpty>
            </div>
          ) : (
            <ol className="mt-5 divide-y divide-slate-100">
              {data.top_products.map((product, index) => (
                <li
                  key={`${product.product_id ?? 'deleted'}-${product.sku}`}
                  className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 tabular-nums">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    {product.product_id !== null ? (
                      <Link
                        to={`/admin/products/${product.product_id}/edit`}
                        className="block truncate text-sm font-semibold text-ink transition-colors hover:text-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                      >
                        {product.name}
                      </Link>
                    ) : (
                      <p className="truncate text-sm font-semibold text-ink">{product.name}</p>
                    )}
                    <p className="mt-0.5 text-xs text-slate-500">
                      SKU {product.sku} · {formatQuantity(product.units_sold, 'unit')} sold
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                    {formatMoney(product.revenue_cents, currency)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section
          aria-labelledby="low-stock-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="low-stock-heading" className="text-lg font-bold tracking-tight text-ink">
                Low stock
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Active products that need restocking soon.
              </p>
            </div>
            <Link
              to="/admin/products?stock=low"
              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-semibold text-accent-700 transition-colors hover:text-accent-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              View all
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          {data.low_stock.length === 0 ? (
            <div className="mt-5">
              <PanelEmpty>Stock levels look healthy. Nothing needs restocking.</PanelEmpty>
            </div>
          ) : (
            <ul className="mt-5 divide-y divide-slate-100">
              {data.low_stock.map((product) => (
                <li key={product.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                    <Package className="size-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/admin/products/${product.id}/edit`}
                      className="block truncate text-sm font-semibold text-ink transition-colors hover:text-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                    >
                      {product.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500">
                      SKU {product.sku} · {product.stock_quantity} left
                    </p>
                  </div>
                  <StockStatusBadge
                    quantity={product.stock_quantity}
                    threshold={product.threshold}
                    className="shrink-0"
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section
        aria-labelledby="recent-orders-heading"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex items-start justify-between gap-3 p-5 sm:p-6">
          <div>
            <h2 id="recent-orders-heading" className="text-lg font-bold tracking-tight text-ink">
              Recent orders
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              The five latest orders across every status.
            </p>
          </div>
          <Link
            to="/admin/orders"
            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-semibold text-accent-700 transition-colors hover:text-accent-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
          >
            View all
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        {data.recent_orders.length === 0 ? (
          <div className="border-t border-slate-200 px-5 py-5 sm:px-6">
            <PanelEmpty>No orders have been placed yet.</PanelEmpty>
          </div>
        ) : (
          <div className="overflow-x-auto border-t border-slate-200">
            <table className="w-full min-w-[720px] text-left text-sm">
              <caption className="sr-only">Recent orders</caption>
              <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold sm:px-6">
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
                  <th scope="col" className="px-4 py-3 text-right font-semibold">
                    Total
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold sm:px-6">
                    Placed
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_orders.map((order) => (
                  <tr key={order.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 sm:px-6">
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="font-semibold text-ink underline decoration-slate-300 underline-offset-4 transition-colors hover:text-accent-700 hover:decoration-accent-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                      >
                        {order.order_number}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{order.customer_name}</td>
                    <td className="px-4 py-3.5">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="px-4 py-3.5">
                      <PaymentStatusBadge
                        status={order.payment_status}
                        orderStatus={order.status}
                      />
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-ink tabular-nums">
                      {formatMoney(order.total_cents, currency)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap text-slate-600 tabular-nums sm:px-6">
                      {formatDate(order.placed_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

export function DashboardPage() {
  useDocumentTitle('Dashboard')
  const [searchParams, setSearchParams] = useSearchParams()
  const period = parseDashboardPeriod(searchParams.get('period'))
  const dashboardQuery = useAdminDashboard(period)

  const handlePeriodChange = (next: DashboardPeriod) => {
    setSearchParams(next === 30 ? {} : { period: String(next) }, { replace: true })
  }

  const data = dashboardQuery.data

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Overview"
        title="Dashboard"
        description="A quick read on sales, fulfilment, and stock across the store."
        actions={<PeriodSelector period={period} onChange={handlePeriodChange} />}
      />

      {dashboardQuery.isPending ? (
        <DashboardSkeleton />
      ) : dashboardQuery.isError ? (
        <ErrorState
          title="We could not load the dashboard"
          message={
            isApiError(dashboardQuery.error)
              ? dashboardQuery.error.message
              : 'Something went wrong while fetching store metrics. Please try again.'
          }
          onRetry={() => void dashboardQuery.refetch()}
        />
      ) : data ? (
        <div
          aria-busy={dashboardQuery.isFetching}
          className={cn('space-y-6 transition-opacity', dashboardQuery.isFetching && 'opacity-70')}
        >
          {dashboardQuery.isFetching ? (
            <p role="status" className="text-right text-xs font-medium text-slate-500">
              Updating metrics…
            </p>
          ) : null}
          <DashboardContent data={data} />
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <PackageOpen className="size-4.5" aria-hidden="true" />
            No dashboard data is available yet.
          </div>
        </div>
      )}
    </div>
  )
}
