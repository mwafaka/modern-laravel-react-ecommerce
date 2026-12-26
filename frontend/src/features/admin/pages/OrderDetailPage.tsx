import {
  ArrowRight,
  Banknote,
  Clock,
  Lock,
  MapPin,
  PackageOpen,
  ShoppingBag,
  UserRound,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { OrderStatusBadge, PaymentStatusBadge } from '../../../components/order/OrderStatusBadge'
import { ProductImage } from '../../../components/product/ProductImage'
import { Button } from '../../../components/ui/Button'
import { buttonClasses } from '../../../components/ui/buttonClasses'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { Skeleton } from '../../../components/ui/Skeleton'
import { Textarea } from '../../../components/ui/Textarea'
import { useToast } from '../../../components/ui/useToast'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import { formatDateTime, formatMoney, orderStatusLabel } from '../../../lib/format'
import type { AdminOrderTargetStatus } from '../../../lib/types'
import { AdminPageHeader } from '../components/AdminPageHeader'
import { useAdminOrder, useUpdateAdminOrderStatus } from '../hooks'
import { ADMIN_ORDER_TRANSITIONS, orderStatusActionLabel } from '../params'

const DEFAULT_NOTES: Record<AdminOrderTargetStatus, string> = {
  processing: 'Order accepted for fulfillment',
  shipped: 'Order handed to carrier',
  delivered: 'Order delivered and payment collected',
  cancelled: 'Order cancelled by administrator',
}

const TRANSITION_COPY: Record<
  AdminOrderTargetStatus,
  {
    title: string
    description: string
    confirmLabel: string
    successTitle: string
  }
> = {
  processing: {
    title: 'Start processing this order?',
    description: 'The customer will see that their order is being prepared for fulfilment.',
    confirmLabel: 'Start processing',
    successTitle: 'Order accepted',
  },
  shipped: {
    title: 'Mark this order as shipped?',
    description: 'The customer will see that their order has been handed to the carrier.',
    confirmLabel: 'Mark as shipped',
    successTitle: 'Order shipped',
  },
  delivered: {
    title: 'Mark this order as delivered?',
    description:
      'This records the order as delivered and marks cash on delivery as paid. This cannot be undone.',
    confirmLabel: 'Mark as delivered',
    successTitle: 'Order delivered',
  },
  cancelled: {
    title: 'Cancel this order?',
    description:
      'The customer will see that the order was cancelled, and reserved stock will be returned to inventory. This cannot be undone.',
    confirmLabel: 'Cancel order',
    successTitle: 'Order cancelled',
  },
}

function AdminOrderDetailSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading order details…</span>
      <div>
        <Skeleton className="h-9 w-28 rounded-full" />
        <Skeleton className="mt-4 h-8 w-64" />
        <Skeleton className="mt-2 h-4 w-72" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
        <div className="space-y-6">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
          <Skeleton className="h-52 rounded-2xl" />
        </div>
      </div>
    </div>
  )
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const orderQuery = useAdminOrder(id)
  const updateStatus = useUpdateAdminOrderStatus()
  const { notify } = useToast()

  const [targetStatus, setTargetStatus] = useState<AdminOrderTargetStatus | null>(null)
  const [note, setNote] = useState('')
  const [dialogError, setDialogError] = useState<string | null>(null)

  const order = orderQuery.data
  useDocumentTitle(order ? `Order ${order.order_number}` : 'Order details')

  if (orderQuery.isPending) {
    return <AdminOrderDetailSkeleton />
  }

  if (orderQuery.isError) {
    const status = isApiError(orderQuery.error) ? orderQuery.error.status : null

    const body =
      status === 404 ? (
        <EmptyState
          icon={<PackageOpen className="size-7" />}
          title="We could not find that order"
          description="It may have been removed, or the link might be incorrect. Head back to the order list to find what you need."
          action={
            <Link to="/admin/orders" className={buttonClasses()}>
              Back to orders
            </Link>
          }
        />
      ) : status === 403 ? (
        <EmptyState
          icon={<Lock className="size-7" />}
          title="You do not have permission to view this order"
          description="Only administrators can manage customer orders."
          action={
            <Link to="/admin/orders" className={buttonClasses()}>
              Back to orders
            </Link>
          }
        />
      ) : (
        <ErrorState
          title="We could not load this order"
          message={
            isApiError(orderQuery.error)
              ? orderQuery.error.message
              : 'Something went wrong while fetching this order. Please try again.'
          }
          onRetry={() => void orderQuery.refetch()}
        />
      )

    return (
      <div className="space-y-6">
        <AdminPageHeader
          eyebrow="Fulfilment"
          title="Order details"
          backTo="/admin/orders"
          backLabel="Back to orders"
        />
        {body}
      </div>
    )
  }

  if (!order) {
    return null
  }

  const allowedTransitions = ADMIN_ORDER_TRANSITIONS[order.status]
  const timeline = [...order.status_history].sort((a, b) => {
    const timeA = a.created_at ? new Date(a.created_at).getTime() : 0
    const timeB = b.created_at ? new Date(b.created_at).getTime() : 0
    return timeA - timeB || a.id - b.id
  })

  const openTransitionDialog = (status: AdminOrderTargetStatus) => {
    setTargetStatus(status)
    setNote('')
    setDialogError(null)
  }

  const closeTransitionDialog = () => {
    if (!updateStatus.isPending) {
      setTargetStatus(null)
      setDialogError(null)
    }
  }

  const handleConfirmTransition = () => {
    if (!targetStatus) {
      return
    }

    const target = targetStatus
    const trimmedNote = note.trim()
    setDialogError(null)

    updateStatus.mutate(
      {
        id: order.id,
        payload: trimmedNote === '' ? { status: target } : { status: target, note: trimmedNote },
      },
      {
        onSuccess: (updated) => {
          notify({
            tone: 'success',
            title: TRANSITION_COPY[target].successTitle,
            message: `Order ${updated.order_number} is now ${orderStatusLabel(updated.status).toLowerCase()}.`,
          })
          setTargetStatus(null)
          setNote('')
          setDialogError(null)
        },
        onError: (error) => {
          setDialogError(
            isApiError(error)
              ? error.message
              : 'We could not update this order right now. Please try again.',
          )
        },
      },
    )
  }

  const closedMessage =
    order.status === 'delivered'
      ? 'This order has been delivered and is now closed. No further status changes are possible.'
      : order.status === 'cancelled'
        ? 'This order was cancelled and is now closed. No further status changes are possible.'
        : 'This order is complete.'

  const paymentNote =
    order.status === 'cancelled' && order.payment_status === 'pending'
      ? 'This order was cancelled — no payment is due.'
      : order.payment_status === 'paid'
        ? 'This order has been paid in full.'
        : 'Pay in cash when the order arrives.'

  const transitionCopy = targetStatus ? TRANSITION_COPY[targetStatus] : null

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Fulfilment"
        title={order.order_number}
        backTo="/admin/orders"
        backLabel="Back to orders"
        description={
          <>
            Placed {formatDateTime(order.placed_at)} by{' '}
            <Link
              to={`/admin/customers/${order.customer.id}`}
              className="font-semibold text-accent-700 underline decoration-accent-700/30 underline-offset-2 transition-colors hover:decoration-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              {order.customer.name}
            </Link>{' '}
            ({order.customer.email})
          </>
        }
        actions={
          <>
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.payment_status} orderStatus={order.status} />
          </>
        }
      />

      {orderQuery.isFetching ? (
        <p role="status" className="text-right text-xs font-medium text-slate-500">
          Refreshing order…
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <div className="space-y-6">
          <section
            aria-labelledby="admin-order-status-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <h2
              id="admin-order-status-heading"
              className="text-lg font-bold tracking-tight text-ink"
            >
              Update status
            </h2>

            {allowedTransitions.length > 0 ? (
              <>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  Move this order to its next fulfilment stage. The customer will see the change and
                  your note in their order timeline.
                </p>
                <div className="mt-4 flex flex-wrap gap-2.5">
                  {allowedTransitions.map((status) => (
                    <Button
                      key={status}
                      variant={status === 'cancelled' ? 'danger-outline' : 'primary'}
                      onClick={() => openTransitionDialog(status)}
                    >
                      {status === 'cancelled' ? (
                        <X className="size-4" aria-hidden="true" />
                      ) : (
                        <ArrowRight className="size-4" aria-hidden="true" />
                      )}
                      {orderStatusActionLabel(status)}
                    </Button>
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{closedMessage}</p>
            )}
          </section>

          <section
            aria-labelledby="admin-order-items-heading"
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
              <h2
                id="admin-order-items-heading"
                className="text-lg font-bold tracking-tight text-ink"
              >
                Items
              </h2>
              <span className="text-sm text-slate-500">
                {order.total_quantity} {order.total_quantity === 1 ? 'item' : 'items'}
              </span>
            </div>

            <ul className="divide-y divide-slate-100">
              {order.items.map((item) => (
                <li key={item.id} className="flex gap-4 px-5 py-4 sm:px-6 sm:py-5">
                  <ProductImage
                    src={item.image_url}
                    alt={item.name}
                    className="size-20 shrink-0 rounded-xl border border-slate-200 sm:size-24"
                    compactPlaceholder
                  />
                  <div className="flex min-w-0 flex-1 flex-col justify-center">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="text-[0.95rem] leading-snug font-semibold text-ink sm:text-base">
                          {item.product_id !== null ? (
                            <Link
                              to={`/admin/products/${item.product_id}/edit`}
                              className="transition-colors hover:text-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                            >
                              {item.name}
                            </Link>
                          ) : (
                            item.name
                          )}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">SKU {item.sku}</p>
                        <p className="mt-2 text-sm text-slate-600">
                          Qty {item.quantity} × {formatMoney(item.unit_price_cents, order.currency)}{' '}
                          each
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold text-ink tabular-nums sm:text-base">
                        {formatMoney(item.line_total_cents, order.currency)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section
            aria-labelledby="admin-order-timeline-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <h2
              id="admin-order-timeline-heading"
              className="text-lg font-bold tracking-tight text-ink"
            >
              Order timeline
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Every status update on this order, newest at the bottom.
            </p>

            <ol className="mt-6">
              {timeline.map((entry, index) => (
                <li key={entry.id} className="relative flex gap-4 pb-7 last:pb-0">
                  {index < timeline.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-7 bottom-0 left-[0.6875rem] w-px bg-slate-200"
                    />
                  ) : null}
                  <span
                    aria-hidden="true"
                    className="relative mt-1.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50"
                  >
                    <span className="size-2 rounded-full bg-accent-600" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <OrderStatusBadge status={entry.to_status} />
                      <span className="text-xs text-slate-500">
                        {formatDateTime(entry.created_at)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-ink-soft">{entry.note}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Updated by {entry.changed_by?.name ?? 'Veyra team'}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-6" aria-label="Order summary, customer, and delivery">
          <section
            aria-labelledby="admin-order-summary-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <h2
              id="admin-order-summary-heading"
              className="text-lg font-bold tracking-tight text-ink"
            >
              Summary
            </h2>

            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Subtotal</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {formatMoney(order.subtotal_cents, order.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-slate-500">Shipping</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {order.shipping_total_cents === 0
                    ? 'Free'
                    : formatMoney(order.shipping_total_cents, order.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-3 text-base">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="text-xl font-bold tracking-tight text-ink tabular-nums">
                  {formatMoney(order.total_cents, order.currency)}
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex items-start gap-3 rounded-xl bg-accent-50 px-4 py-3.5">
              <Banknote className="mt-0.5 size-4.5 shrink-0 text-accent-700" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-accent-900">
                  {order.payment_method === 'cod' ? 'Cash on delivery' : order.payment_method}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-accent-900/75">{paymentNote}</p>
              </div>
            </div>
          </section>

          <section
            aria-labelledby="admin-order-customer-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="flex items-center gap-2.5">
              <UserRound className="size-4.5 text-accent-700" aria-hidden="true" />
              <h2
                id="admin-order-customer-heading"
                className="text-lg font-bold tracking-tight text-ink"
              >
                Customer
              </h2>
            </div>
            <div className="mt-3.5 space-y-1 text-sm">
              <p className="font-semibold text-ink">
                <Link
                  to={`/admin/customers/${order.customer.id}`}
                  className="underline decoration-slate-300 underline-offset-4 transition-colors hover:text-accent-700 hover:decoration-accent-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                >
                  {order.customer.name}
                </Link>
              </p>
              <p className="break-words text-slate-600">
                <a
                  href={`mailto:${order.customer.email}`}
                  className="transition-colors hover:text-accent-700"
                >
                  {order.customer.email}
                </a>
              </p>
            </div>
            <Link
              to={`/admin/customers/${order.customer.id}`}
              className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-full text-sm font-semibold text-accent-700 transition-colors hover:text-accent-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              View customer
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </section>

          <section
            aria-labelledby="admin-order-shipping-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="flex items-center gap-2.5">
              <MapPin className="size-4.5 text-accent-700" aria-hidden="true" />
              <h2
                id="admin-order-shipping-heading"
                className="text-lg font-bold tracking-tight text-ink"
              >
                Delivery address
              </h2>
            </div>
            <address className="mt-3.5 text-sm leading-relaxed text-ink-soft not-italic">
              <p className="font-semibold text-ink">{order.shipping.name}</p>
              <p className="mt-0.5 text-slate-500">{order.shipping.phone}</p>
              <p className="mt-3">{order.shipping.address_line1}</p>
              {order.shipping.address_line2 ? <p>{order.shipping.address_line2}</p> : null}
              <p>
                {order.shipping.city}, {order.shipping.state} {order.shipping.postal_code}
              </p>
              <p>{order.shipping.country}</p>
            </address>
          </section>

          {order.customer_note ? (
            <section
              aria-labelledby="admin-order-note-heading"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            >
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="size-4.5 text-clay-600" aria-hidden="true" />
                <h2
                  id="admin-order-note-heading"
                  className="text-lg font-bold tracking-tight text-ink"
                >
                  Customer note
                </h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-ink-soft">
                {order.customer_note}
              </p>
            </section>
          ) : null}
        </aside>
      </div>

      <ConfirmDialog
        open={targetStatus !== null}
        title={transitionCopy?.title ?? 'Update order status?'}
        description={transitionCopy?.description}
        confirmLabel={transitionCopy?.confirmLabel ?? 'Update order'}
        cancelLabel="Go back"
        loadingLabel="Updating order…"
        tone={targetStatus === 'cancelled' ? 'danger' : 'primary'}
        onConfirm={handleConfirmTransition}
        onCancel={closeTransitionDialog}
        isLoading={updateStatus.isPending}
        error={dialogError}
      >
        {targetStatus ? (
          <>
            <Textarea
              label="Timeline note (optional)"
              placeholder={DEFAULT_NOTES[targetStatus]}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              maxLength={500}
              hint={`Leave blank to use “${DEFAULT_NOTES[targetStatus]}”. Shown to the customer on their order page.`}
            />
            <p className="mt-2 text-right text-xs text-slate-500 tabular-nums">
              {note.length}/500 characters
            </p>
            {targetStatus === 'cancelled' ? (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                <Clock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                Cancelling returns every item in this order to inventory.
              </p>
            ) : null}
          </>
        ) : null}
      </ConfirmDialog>
    </div>
  )
}
