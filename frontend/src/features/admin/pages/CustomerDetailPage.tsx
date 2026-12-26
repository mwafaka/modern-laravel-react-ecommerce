import {
  ArrowRight,
  CalendarDays,
  Lock,
  Mail,
  PackageOpen,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  UserRound,
  Wallet,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { OrderStatusBadge, PaymentStatusBadge } from '../../../components/order/OrderStatusBadge'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { buttonClasses } from '../../../components/ui/buttonClasses'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { Skeleton } from '../../../components/ui/Skeleton'
import { useToast } from '../../../components/ui/useToast'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import { formatDate, formatDateTime, formatMoney, formatQuantity } from '../../../lib/format'
import type { CustomerDetail } from '../../../lib/types'
import { initials } from '../../../lib/utils'
import { ActiveStatusBadge } from '../components/AdminBadge'
import { AdminPageHeader } from '../components/AdminPageHeader'
import { StatCard } from '../components/StatCard'
import { useAdminCustomer, useUpdateAdminCustomer } from '../hooks'

function CustomerDetailSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading customer details…</span>
      <div>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="mt-4 h-9 w-64" />
        <Skeleton className="mt-2 h-4 w-72" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-32 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </div>
  )
}

function CustomerContent({ customer }: { customer: CustomerDetail }) {
  const updateCustomer = useUpdateAdminCustomer()
  const { notify } = useToast()

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)

  const willDeactivate = customer.is_active
  const averageOrderValue =
    customer.orders_count > 0 ? Math.round(customer.total_spent_cents / customer.orders_count) : 0
  const recentOrders = [...customer.recent_orders].sort((a, b) => {
    const timeA = new Date(a.placed_at).getTime()
    const timeB = new Date(b.placed_at).getTime()
    return timeB - timeA || b.id - a.id
  })

  const openConfirm = () => {
    setDialogError(null)
    setConfirmOpen(true)
  }

  const closeConfirm = () => {
    if (!updateCustomer.isPending) {
      setConfirmOpen(false)
      setDialogError(null)
    }
  }

  const confirmToggle = () => {
    setDialogError(null)
    const nextActive = !customer.is_active

    updateCustomer.mutate(
      { id: customer.id, payload: { is_active: nextActive } },
      {
        onSuccess: (updated) => {
          notify({
            tone: 'success',
            title: updated.is_active ? 'Customer reactivated' : 'Customer deactivated',
            message: updated.is_active
              ? `${updated.name} can sign in and place orders again.`
              : `${updated.name} can no longer sign in or place new orders.`,
          })
          setConfirmOpen(false)
          setDialogError(null)
        },
        onError: (error) => {
          if (isApiError(error) && error.status === 404) {
            setConfirmOpen(false)
            notify({
              tone: 'error',
              title: 'Customer not found',
              message:
                'This customer may have been removed. Refresh the customer list to continue.',
            })
            return
          }

          setDialogError(
            isApiError(error)
              ? error.message
              : 'We could not update this customer right now. Please try again.',
          )
        },
      },
    )
  }

  return (
    <>
      {!customer.is_active ? (
        <Alert tone="warning" title="This account is deactivated">
          {customer.name} cannot sign in or place new orders. Their existing orders and history are
          kept intact, and you can reactivate the account at any time.
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Orders"
          value={formatQuantity(customer.orders_count, 'order')}
          hint="Excludes cancelled orders"
          icon={ShoppingBag}
        />
        <StatCard
          label="Total spent"
          value={formatMoney(customer.total_spent_cents)}
          hint="Excludes cancelled orders"
          icon={Wallet}
          tone="accent"
        />
        <StatCard
          label="Average order"
          value={formatMoney(averageOrderValue)}
          hint={
            customer.orders_count > 0
              ? `Across ${formatQuantity(customer.orders_count, 'order')}`
              : 'No completed orders yet'
          }
          icon={Receipt}
        />
        <StatCard
          label="Last order"
          value={customer.last_order_at ? formatDate(customer.last_order_at) : 'Never'}
          hint={
            customer.last_order_at
              ? formatDateTime(customer.last_order_at)
              : 'This customer has not ordered yet'
          }
          icon={CalendarDays}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <section
          aria-labelledby="customer-orders-heading"
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2
                id="customer-orders-heading"
                className="text-lg font-bold tracking-tight text-ink"
              >
                Recent orders
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                The five latest orders across every status.
              </p>
            </div>
            <Link
              to={`/admin/orders?search=${encodeURIComponent(customer.email)}`}
              className="mt-2 inline-flex min-h-9 shrink-0 items-center gap-1 self-start rounded-full px-2 text-xs font-semibold text-accent-700 transition-colors hover:text-accent-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 sm:mt-0 sm:self-auto"
            >
              All in orders
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <div className="p-5 sm:p-6">
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
                <PackageOpen className="mx-auto size-7 text-slate-400" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-ink">No orders yet</p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                  When {customer.name} checks out, their orders will appear here and in the orders
                  queue.
                </p>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="sr-only">Recent orders for {customer.name}</caption>
                <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-semibold sm:px-6">
                      Order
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
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="align-middle hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 sm:px-6">
                        <Link
                          to={`/admin/orders/${order.id}`}
                          className="font-semibold text-ink underline decoration-slate-300 underline-offset-4 transition-colors hover:text-accent-700 hover:decoration-accent-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                        >
                          {order.order_number}
                        </Link>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatQuantity(order.total_quantity, 'item')}
                        </p>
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
                      <td className="px-4 py-3.5 text-right font-semibold text-ink tabular-nums">
                        {formatMoney(order.total_cents, order.currency)}
                      </td>
                      <td className="px-5 py-3.5 text-right text-xs whitespace-nowrap text-slate-600 tabular-nums sm:px-6">
                        {formatDateTime(order.placed_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="space-y-6" aria-label="Customer account and contact details">
          <section
            aria-labelledby="customer-account-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="flex items-center gap-2.5">
              <UserRound className="size-4.5 text-accent-700" aria-hidden="true" />
              <h2
                id="customer-account-heading"
                className="text-lg font-bold tracking-tight text-ink"
              >
                Account
              </h2>
            </div>

            <dl className="mt-4 space-y-3.5 text-sm">
              <div>
                <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Email
                </dt>
                <dd className="mt-1 flex items-center gap-2 break-all font-medium text-ink">
                  <Mail className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <a
                    href={`mailto:${customer.email}`}
                    className="underline decoration-slate-300 underline-offset-4 transition-colors hover:text-accent-700 hover:decoration-accent-600"
                  >
                    {customer.email}
                  </a>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3.5">
                <dt className="text-slate-500">Customer ID</dt>
                <dd className="font-semibold text-ink tabular-nums">#{customer.id}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Joined</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {formatDate(customer.created_at)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Account access</dt>
                <dd>
                  <ActiveStatusBadge active={customer.is_active} />
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="customer-access-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="size-4.5 text-accent-700" aria-hidden="true" />
              <h2
                id="customer-access-heading"
                className="text-lg font-bold tracking-tight text-ink"
              >
                Account access
              </h2>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {customer.is_active
                ? 'This customer can sign in, place orders, and view their order history.'
                : 'This customer cannot sign in or place new orders while deactivated.'}
            </p>
            <Button
              variant={customer.is_active ? 'danger-outline' : 'primary'}
              fullWidth
              className="mt-4"
              onClick={openConfirm}
            >
              {customer.is_active ? 'Deactivate customer' : 'Reactivate customer'}
            </Button>
            <p className="mt-2.5 text-center text-xs text-slate-500">
              {customer.is_active
                ? 'Deactivation blocks sign-in and new orders. Existing orders stay intact.'
                : 'Reactivation restores sign-in and ordering immediately.'}
            </p>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={willDeactivate ? 'Deactivate this customer?' : 'Reactivate this customer?'}
        description={
          willDeactivate
            ? `${customer.name} will no longer be able to sign in or place new orders. Their order history stays intact.`
            : `${customer.name} will be able to sign in and place orders again right away.`
        }
        confirmLabel={willDeactivate ? 'Deactivate customer' : 'Reactivate customer'}
        cancelLabel={willDeactivate ? 'Keep active' : 'Keep deactivated'}
        loadingLabel={willDeactivate ? 'Deactivating customer…' : 'Reactivating customer…'}
        tone={willDeactivate ? 'danger' : 'primary'}
        onConfirm={confirmToggle}
        onCancel={closeConfirm}
        isLoading={updateCustomer.isPending}
        error={dialogError}
      />
    </>
  )
}

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>()
  const customerQuery = useAdminCustomer(id)
  const customer = customerQuery.data

  useDocumentTitle(customer ? customer.name : 'Customer details')

  if (customerQuery.isPending) {
    return <CustomerDetailSkeleton />
  }

  if (customerQuery.isError) {
    const status = isApiError(customerQuery.error) ? customerQuery.error.status : null

    const body =
      status === 404 ? (
        <EmptyState
          icon={<PackageOpen className="size-7" />}
          title="We could not find that customer"
          description="They may have been removed, or the link might be incorrect. Head back to the customer list to find what you need."
          action={
            <Link to="/admin/customers" className={buttonClasses()}>
              Back to customers
            </Link>
          }
        />
      ) : status === 403 ? (
        <EmptyState
          icon={<Lock className="size-7" />}
          title="You do not have permission to view this customer"
          description="Only administrators can review customer accounts."
          action={
            <Link to="/admin/customers" className={buttonClasses()}>
              Back to customers
            </Link>
          }
        />
      ) : (
        <ErrorState
          title="We could not load this customer"
          message={
            isApiError(customerQuery.error)
              ? customerQuery.error.message
              : 'Something went wrong while fetching this customer. Please try again.'
          }
          onRetry={() => void customerQuery.refetch()}
        />
      )

    return (
      <div className="space-y-6">
        <AdminPageHeader
          eyebrow="Community"
          title="Customer details"
          backTo="/admin/customers"
          backLabel="Back to customers"
        />
        {body}
      </div>
    )
  }

  if (!customer) {
    return null
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Community"
        title={customer.name}
        backTo="/admin/customers"
        backLabel="Back to customers"
        description={
          <>
            Customer since {formatDate(customer.created_at)} · {customer.email}
          </>
        }
        actions={
          <>
            <span
              aria-hidden="true"
              className="flex size-11 items-center justify-center rounded-full bg-sand text-sm font-bold text-accent-800"
            >
              {initials(customer.name)}
            </span>
            <ActiveStatusBadge active={customer.is_active} />
          </>
        }
      />

      {customerQuery.isFetching ? (
        <p role="status" className="text-right text-xs font-medium text-slate-500">
          Refreshing customer…
        </p>
      ) : null}

      <CustomerContent customer={customer} />
    </div>
  )
}
