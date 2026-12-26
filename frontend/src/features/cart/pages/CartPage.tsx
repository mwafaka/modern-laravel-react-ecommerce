import { ArrowRight, ShieldCheck, ShoppingBag, Trash2, Truck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { ProductImage } from '../../../components/product/ProductImage'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { buttonClasses } from '../../../components/ui/buttonClasses'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { QuantitySelector } from '../../../components/ui/QuantitySelector'
import { Skeleton } from '../../../components/ui/Skeleton'
import { Spinner } from '../../../components/ui/Spinner'
import { useToast } from '../../../components/ui/useToast'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import { formatMoney, formatQuantity } from '../../../lib/format'
import type { Cart, CartItem } from '../../../lib/types'
import { cn } from '../../../lib/utils'
import { useCart, useRemoveCartItem, useUpdateCartItem } from '../hooks'

function CartSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14"
    >
      <span className="sr-only">Loading your bag…</span>
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-3 h-11 w-56" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className="flex gap-4 rounded-3xl border border-line bg-surface p-5">
              <Skeleton className="size-24 shrink-0 rounded-2xl sm:size-28" />
              <div className="flex-1 space-y-3 pt-1">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-5 w-1/2" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-11 w-36 rounded-full" />
              </div>
            </div>
          ))}
        </div>
        <Skeleton className="h-80 rounded-3xl" />
      </div>
    </div>
  )
}

function CartLine({
  item,
  currency,
  isUpdating,
  isRemoving,
  onQuantityChange,
  onRemove,
}: {
  item: CartItem
  currency: string
  isUpdating: boolean
  isRemoving: boolean
  onQuantityChange: (quantity: number) => void
  onRemove: () => void
}) {
  const pending = isUpdating || isRemoving
  const maxQuantity = Math.max(1, Math.min(99, item.product.stock_quantity))
  const productName = item.product.name

  const thumbnail = (
    <ProductImage
      src={item.product.primary_image_url}
      alt=""
      className="size-24 shrink-0 rounded-2xl border border-line sm:size-28"
      compactPlaceholder
    />
  )

  return (
    <li className={cn('p-4 sm:p-5', !item.available && 'bg-amber-50/50')}>
      <div className="flex gap-4">
        {item.product.is_active ? (
          <Link
            to={`/products/${item.product.slug}`}
            tabIndex={-1}
            aria-hidden="true"
            className="shrink-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-600"
          >
            {thumbnail}
          </Link>
        ) : (
          thumbnail
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {!item.available ? (
                <span className="mb-1.5 inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[0.65rem] font-bold tracking-wide text-amber-900 uppercase">
                  Unavailable
                </span>
              ) : null}
              <h2 className="text-base leading-snug font-semibold text-ink sm:text-lg">
                {item.product.is_active ? (
                  <Link
                    to={`/products/${item.product.slug}`}
                    className="rounded-sm transition-colors hover:text-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                  >
                    {productName}
                  </Link>
                ) : (
                  productName
                )}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {formatMoney(item.unit_price_cents, currency)} each
              </p>
            </div>

            <div className="shrink-0 text-right">
              <p
                className={cn(
                  'text-sm font-semibold tabular-nums',
                  item.available ? 'text-ink' : 'text-muted',
                )}
              >
                {formatMoney(item.line_total_cents, currency)}
              </p>
              {!item.available ? (
                <p className="mt-0.5 text-[0.68rem] font-medium text-amber-900">
                  Not included in total
                </p>
              ) : null}
            </div>
          </div>

          {item.issue ? (
            <p
              role="status"
              className="mt-3 rounded-xl border border-amber-700/15 bg-amber-50 px-3 py-2 text-xs leading-relaxed font-medium text-amber-900"
            >
              {item.issue}
            </p>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            {item.available ? (
              <QuantitySelector
                value={item.quantity}
                onChange={onQuantityChange}
                min={1}
                max={maxQuantity}
                disabled={pending}
                size="sm"
                label={`Quantity for ${productName}`}
              />
            ) : (
              <span className="text-xs font-medium text-amber-900">
                Remove this piece to continue to checkout.
              </span>
            )}

            <Button
              variant="ghost"
              size="sm"
              onClick={onRemove}
              disabled={pending}
              aria-label={`Remove ${productName} from bag`}
              className="px-3 text-danger-700 hover:bg-danger-50 active:bg-danger-100"
            >
              {isRemoving ? (
                <>
                  <Spinner className="size-4" />
                  Removing…
                </>
              ) : (
                <>
                  <Trash2 className="size-4" aria-hidden="true" />
                  Remove
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </li>
  )
}

function FreeShippingMeter({ cart }: { cart: Cart }) {
  const threshold = cart.free_shipping_threshold_cents
  const remaining = Math.max(0, threshold - cart.subtotal_cents)
  const progress =
    threshold > 0 ? Math.min(100, Math.round((cart.subtotal_cents / threshold) * 100)) : 100

  if (threshold <= 0) {
    return null
  }

  return (
    <div className="rounded-2xl bg-accent-50 px-4 py-3.5">
      <div className="flex items-start gap-2.5">
        <Truck className="mt-0.5 size-4.5 shrink-0 text-accent-700" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-xs leading-relaxed font-semibold text-accent-900">
            {remaining > 0
              ? `Add ${formatMoney(remaining, cart.currency)} more for complimentary shipping.`
              : 'You have unlocked complimentary shipping.'}
          </p>
          <div
            role="progressbar"
            aria-label="Progress toward free shipping"
            aria-valuemin={0}
            aria-valuemax={threshold}
            aria-valuenow={Math.min(cart.subtotal_cents, threshold)}
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-accent-100"
          >
            <div
              className="h-full rounded-full bg-accent-600 transition-[width] duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

export function CartPage() {
  useDocumentTitle('Your bag')
  const cartQuery = useCart(true)
  const updateItem = useUpdateCartItem()
  const removeItem = useRemoveCartItem()
  const { notify } = useToast()
  const [itemError, setItemError] = useState<string | null>(null)

  if (cartQuery.isPending) {
    return <CartSkeleton />
  }

  if (cartQuery.isError) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 lg:py-24">
        <ErrorState
          title="We could not load your bag"
          message={
            isApiError(cartQuery.error)
              ? cartQuery.error.message
              : 'Something went wrong while fetching your bag. Please try again.'
          }
          onRetry={() => void cartQuery.refetch()}
        />
      </div>
    )
  }

  const cart = cartQuery.data

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 lg:py-20">
        <h1 className="text-center font-display text-4xl font-medium tracking-tight text-ink sm:text-5xl">
          Your bag
        </h1>
        <EmptyState
          className="mt-8 border-solid bg-surface"
          icon={<ShoppingBag className="size-7" />}
          title="Your bag is empty"
          description="Start with something small — a warm light, a soft throw, or a notebook worth opening every morning."
          action={
            <Link to="/products" className={buttonClasses({ size: 'lg' })}>
              Explore the collection
              <ArrowRight className="size-4.5" aria-hidden="true" />
            </Link>
          }
        />
      </div>
    )
  }

  const handleQuantityChange = (item: CartItem, quantity: number) => {
    if (quantity === item.quantity) {
      return
    }

    setItemError(null)
    updateItem.mutate(
      { itemId: item.id, quantity },
      {
        onError: (error) => {
          setItemError(
            isApiError(error)
              ? error.message
              : 'We could not update that quantity. Please try again.',
          )
        },
      },
    )
  }

  const handleRemove = (item: CartItem) => {
    setItemError(null)
    removeItem.mutate(item.id, {
      onSuccess: () => {
        notify({ tone: 'success', message: `${item.product.name} was removed from your bag.` })
      },
      onError: (error) => {
        setItemError(
          isApiError(error) ? error.message : 'We could not remove that item. Please try again.',
        )
      },
    })
  }

  const updatingItemId = updateItem.isPending ? updateItem.variables?.itemId : undefined
  const removingItemId = removeItem.isPending ? removeItem.variables : undefined
  const blocked = cart.has_unavailable_items

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[0.7rem] font-bold tracking-[0.18em] text-clay-700 uppercase">
            Almost yours
          </p>
          <h1 className="mt-2 font-display text-4xl font-medium tracking-tight text-ink sm:text-5xl">
            Your bag
          </h1>
          <p className="mt-2 text-sm text-muted">
            {formatQuantity(cart.total_quantity, 'item')} across{' '}
            {formatQuantity(cart.line_count, 'line')}
          </p>
        </div>
        <Link
          to="/products"
          className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full text-sm font-semibold text-accent-700 underline decoration-accent-700/25 underline-offset-4 transition-colors hover:decoration-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 sm:self-auto"
        >
          Continue shopping
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-10">
        <section aria-labelledby="bag-items-heading">
          <h2 id="bag-items-heading" className="sr-only">
            Items in your bag
          </h2>

          {itemError ? (
            <Alert
              tone="error"
              title="Your bag was not updated"
              className="mb-4"
              action={
                <button
                  type="button"
                  onClick={() => setItemError(null)}
                  className="inline-flex min-h-9 items-center rounded-full px-3 text-xs font-semibold underline underline-offset-2"
                >
                  Dismiss
                </button>
              }
            >
              {itemError}
            </Alert>
          ) : null}

          <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_24px_60px_-48px_rgba(23,22,20,0.3)]">
            {cart.items.map((item) => (
              <CartLine
                key={item.id}
                item={item}
                currency={cart.currency}
                isUpdating={updatingItemId === item.id}
                isRemoving={removingItemId === item.id}
                onQuantityChange={(quantity) => handleQuantityChange(item, quantity)}
                onRemove={() => handleRemove(item)}
              />
            ))}
          </ul>

          {blocked ? (
            <Alert tone="warning" title="Some pieces need attention" className="mt-4">
              Unavailable pieces are not included in your total. Remove them from your bag before
              continuing to checkout.
            </Alert>
          ) : null}
        </section>

        <aside aria-label="Order summary" className="lg:sticky lg:top-28">
          <div className="rounded-3xl border border-line bg-surface p-6 shadow-[0_24px_60px_-42px_rgba(23,22,20,0.4)]">
            <h2 className="font-display text-2xl font-medium tracking-tight text-ink">
              Order summary
            </h2>

            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Subtotal</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {formatMoney(cart.subtotal_cents, cart.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted">Shipping</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {cart.shipping_total_cents === 0
                    ? 'Free'
                    : formatMoney(cart.shipping_total_cents, cart.currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-line pt-3 text-base">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-display text-2xl font-semibold tracking-tight text-ink tabular-nums">
                  {formatMoney(cart.total_cents, cart.currency)}
                </dd>
              </div>
            </dl>

            <div className="mt-5">
              <FreeShippingMeter cart={cart} />
            </div>

            {blocked ? (
              <div className="mt-5 space-y-2">
                <Button size="lg" fullWidth disabled>
                  Continue to checkout
                </Button>
                <p className="text-center text-xs leading-relaxed text-amber-900">
                  Remove unavailable pieces to continue.
                </p>
              </div>
            ) : (
              <Link
                to="/checkout"
                className={buttonClasses({ size: 'lg', fullWidth: true, className: 'mt-5' })}
              >
                Continue to checkout
                <ArrowRight className="size-4.5" aria-hidden="true" />
              </Link>
            )}

            <p className="mt-4 flex items-start justify-center gap-2 text-center text-xs leading-relaxed text-muted">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent-700" aria-hidden="true" />
              Cash on delivery — pay only when your order arrives.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
