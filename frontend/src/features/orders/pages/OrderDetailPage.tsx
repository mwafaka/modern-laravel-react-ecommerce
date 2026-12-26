import { ArrowLeft, Banknote, Lock, MapPin, PackageOpen, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { OrderStatusBadge, PaymentStatusBadge } from '../../../components/order/OrderStatusBadge'
import { ProductImage } from '../../../components/product/ProductImage'
import { Alert } from '../../../components/ui/Alert'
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
import { formatDateTime, formatMoney } from '../../../lib/format'
import { useCancelOrder, useOrder } from '../hooks'

function OrderDetailSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14"
    >
      <span className="sr-only">Loading order details…</span>
      <Skeleton className="h-5 w-32" />
      <Skeleton className="mt-5 h-11 w-72" />
      <Skeleton className="mt-3 h-4 w-56" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Skeleton className="h-80 rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl" />
        </div>
        <div className="space-y-6">
          <Skeleton className="h-72 rounded-3xl" />
          <Skeleton className="h-56 rounded-3xl" />
        </div>
      </div>
    </div>
  )
}

function isJustPlacedState(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'justPlaced' in state &&
    (state as { justPlaced?: unknown }).justPlaced === true
  )
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const orderQuery = useOrder(id)
  const cancelOrder = useCancelOrder()
  const { notify } = useToast()

  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelNote, setCancelNote] = useState('')
  const [cancelError, setCancelError] = useState<string | null>(null)

  const order = orderQuery.data
  useDocumentTitle(order ? `Order ${order.order_number}` : 'Order details')

  if (orderQuery.isPending) {
    return <OrderDetailSkeleton />
  }

  if (orderQuery.isError) {
    const status = isApiError(orderQuery.error) ? orderQuery.error.status : null

    if (status === 404) {
      return (
        <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 lg:py-20">
          <EmptyState
            icon={<PackageOpen className="size-7" />}
            title="We could not find that order"
            description="It may have been removed, or the link might be incorrect. Your order history has every order placed with your account."
            action={
              <Link to="/account/orders" className={buttonClasses({ size: 'lg' })}>
                Back to your orders
              </Link>
            }
          />
        </div>
      )
    }

    if (status === 403) {
      return (
        <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 lg:py-20">
          <EmptyState
            icon={<Lock className="size-7" />}
            title="This order is not yours to view"
            description="For your privacy, orders are only visible to the account that placed them."
            action={
              <Link to="/account/orders" className={buttonClasses({ size: 'lg' })}>
                View your orders
              </Link>
            }
          />
        </div>
      )
    }

    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 lg:py-20">
        <ErrorState
          title="We could not load this order"
          message={
            isApiError(orderQuery.error)
              ? orderQuery.error.message
              : 'Something went wrong while fetching this order. Please try again.'
          }
          onRetry={() => void orderQuery.refetch()}
        />
      </div>
    )
  }

  if (!order) {
    return null
  }

  const justPlaced = isJustPlacedState(location.state)
  const timeline = [...order.status_history].sort((a, b) => {
    const timeA = a.created_at ? new Date(a.created_at).getTime() : 0
    const timeB = b.created_at ? new Date(b.created_at).getTime() : 0
    return timeA - timeB || a.id - b.id
  })

  const openCancelDialog = () => {
    setCancelNote('')
    setCancelError(null)
    setCancelOpen(true)
  }

  const closeCancelDialog = () => {
    if (!cancelOrder.isPending) {
      setCancelOpen(false)
      setCancelError(null)
    }
  }

  const handleCancelOrder = () => {
    setCancelError(null)
    const note = cancelNote.trim()

    cancelOrder.mutate(
      { orderId: String(order.id), note: note === '' ? undefined : note },
      {
        onSuccess: (updated) => {
          setCancelOpen(false)
          setCancelNote('')
          setCancelError(null)
          notify({
            tone: 'success',
            title: 'Order cancelled',
            message: `Order ${updated.order_number} has been cancelled. No payment is due.`,
          })
        },
        onError: (error) => {
          setCancelError(
            isApiError(error)
              ? error.message
              : 'We could not cancel this order right now. Please try again.',
          )
        },
      },
    )
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <Link
        to="/account/orders"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full text-sm font-semibold text-ink-soft transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to your orders
      </Link>

      <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[0.7rem] font-bold tracking-[0.18em] text-clay-700 uppercase">
            Order details
          </p>
          <h1 className="mt-2 font-display text-4xl leading-[1.05] font-medium tracking-tight text-ink sm:text-5xl">
            {order.order_number}
          </h1>
          <p className="mt-2 text-sm text-muted">Placed {formatDateTime(order.placed_at)}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <OrderStatusBadge status={order.status} />
          <PaymentStatusBadge status={order.payment_status} orderStatus={order.status} />
        </div>
      </div>

      {justPlaced && order.status === 'pending' ? (
        <Alert tone="success" title="Thank you — your order is confirmed" className="mt-6">
          We have received order {order.order_number}. Please have{' '}
          <span className="font-semibold">{formatMoney(order.total_cents, order.currency)}</span>{' '}
          ready in cash when it arrives. You can follow every update on this page.
        </Alert>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="space-y-6">
          <section
            aria-labelledby="order-items-heading"
            className="rounded-3xl border border-line bg-surface shadow-[0_24px_60px_-52px_rgba(23,22,20,0.35)]"
          >
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-5 sm:px-6">
              <h2
                id="order-items-heading"
                className="font-display text-2xl font-medium tracking-tight text-ink"
              >
                Items
              </h2>
              <span className="text-sm text-muted">
                {order.total_quantity} {order.total_quantity === 1 ? 'item' : 'items'}
              </span>
            </div>

            <ul className="divide-y divide-line">
              {order.items.map((item) => (
                <li key={item.id} className="flex gap-4 px-5 py-4 sm:px-6 sm:py-5">
                  <ProductImage
                    src={item.image_url}
                    alt={item.name}
                    className="size-20 shrink-0 rounded-2xl border border-line sm:size-24"
                    compactPlaceholder
                  />
                  <div className="flex min-w-0 flex-1 flex-col justify-center">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="text-[0.95rem] leading-snug font-semibold text-ink sm:text-base">
                          {item.name}
                        </h3>
                        <p className="mt-1 text-xs text-muted">SKU {item.sku}</p>
                        <p className="mt-2 text-sm text-ink-soft">
                          Qty {item.quantity} · {formatMoney(item.unit_price_cents, order.currency)}{' '}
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
            aria-labelledby="order-journey-heading"
            className="rounded-3xl border border-line bg-surface p-5 shadow-[0_24px_60px_-52px_rgba(23,22,20,0.35)] sm:p-6"
          >
            <h2
              id="order-journey-heading"
              className="font-display text-2xl font-medium tracking-tight text-ink"
            >
              Order journey
            </h2>
            <p className="mt-1 text-sm text-muted">
              Every status update from our studio, newest at the bottom.
            </p>

            <ol className="mt-6">
              {timeline.map((entry, index) => (
                <li key={entry.id} className="relative flex gap-4 pb-7 last:pb-0">
                  {index < timeline.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-7 bottom-0 left-[0.6875rem] w-px bg-line"
                    />
                  ) : null}
                  <span
                    aria-hidden="true"
                    className="relative mt-1.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-line bg-canvas"
                  >
                    <span className="size-2 rounded-full bg-accent-600" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <OrderStatusBadge status={entry.to_status} />
                      <span className="text-xs text-muted">{formatDateTime(entry.created_at)}</span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-ink-soft">{entry.note}</p>
                    <p className="mt-1 text-xs text-muted">
                      Updated by {entry.changed_by?.name ?? 'Veyra team'}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-6" aria-label="Order summary and delivery">
          <section
            aria-labelledby="order-summary-heading"
            className="rounded-3xl border border-line bg-surface p-5 shadow-[0_24px_60px_-42px_rgba(23,22,20,0.4)] sm:p-6"
          >
            <h2
              id="order-summary-heading"
              className="font-display text-2xl font-medium tracking-tight text-ink"
            >
              Summary
            </h2>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Subtotal</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {formatMoney(order.subtotal_cents, order.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Shipping</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {order.shipping_total_cents === 0
                    ? 'Free'
                    : formatMoney(order.shipping_total_cents, order.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-line pt-3 text-base">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-display text-2xl font-semibold tracking-tight text-ink tabular-nums">
                  {formatMoney(order.total_cents, order.currency)}
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex items-start gap-3 rounded-2xl bg-accent-50 px-4 py-3.5">
              <Banknote className="mt-0.5 size-4.5 shrink-0 text-accent-700" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-accent-900">Cash on delivery</p>
                <p className="mt-0.5 text-xs leading-relaxed text-accent-900/75">
                  {order.status === 'cancelled' && order.payment_status === 'pending'
                    ? 'This order was cancelled — no payment is due.'
                    : order.payment_status === 'paid'
                      ? 'This order has been paid in full.'
                      : 'Pay in cash when your order arrives.'}
                </p>
              </div>
            </div>

            {order.status === 'pending' ? (
              <div className="mt-5 border-t border-line pt-5">
                <Button variant="danger-outline" fullWidth onClick={openCancelDialog}>
                  <X className="size-4" aria-hidden="true" />
                  Cancel order
                </Button>
                <p className="mt-2 text-center text-xs leading-relaxed text-muted">
                  Orders can only be cancelled while they are still pending.
                </p>
              </div>
            ) : null}
          </section>

          <section
            aria-labelledby="order-shipping-heading"
            className="rounded-3xl border border-line bg-surface p-5 shadow-[0_24px_60px_-52px_rgba(23,22,20,0.35)] sm:p-6"
          >
            <div className="flex items-center gap-2.5">
              <MapPin className="size-4.5 text-accent-700" aria-hidden="true" />
              <h2
                id="order-shipping-heading"
                className="font-display text-2xl font-medium tracking-tight text-ink"
              >
                Delivery address
              </h2>
            </div>
            <address className="mt-4 text-sm leading-relaxed text-ink-soft not-italic">
              <p className="font-semibold text-ink">{order.shipping.name}</p>
              <p className="mt-0.5 text-muted">{order.shipping.phone}</p>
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
              aria-labelledby="order-note-heading"
              className="rounded-3xl border border-line bg-surface p-5 shadow-[0_24px_60px_-52px_rgba(23,22,20,0.35)] sm:p-6"
            >
              <h2
                id="order-note-heading"
                className="font-display text-xl font-medium tracking-tight text-ink"
              >
                Your note
              </h2>
              <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-ink-soft">
                {order.customer_note}
              </p>
            </section>
          ) : null}
        </aside>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        title="Cancel this order?"
        description="This releases the reserved pieces and cannot be undone."
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        loadingLabel="Cancelling order…"
        onConfirm={handleCancelOrder}
        onCancel={closeCancelDialog}
        isLoading={cancelOrder.isPending}
        error={cancelError}
      >
        <Textarea
          label="Reason for cancelling (optional)"
          placeholder="Changed my mind, ordered the wrong item…"
          value={cancelNote}
          onChange={(event) => setCancelNote(event.target.value)}
          maxLength={500}
          hint={`${cancelNote.length}/500 characters`}
        />
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Your note is shared with our studio team to help us improve.
        </p>
      </ConfirmDialog>
    </div>
  )
}
