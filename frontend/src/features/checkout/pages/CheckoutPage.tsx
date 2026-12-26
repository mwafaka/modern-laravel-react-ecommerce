import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Banknote, Lock, ShieldCheck, ShoppingBag, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { ProductImage } from '../../../components/product/ProductImage'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { buttonClasses } from '../../../components/ui/buttonClasses'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { Input } from '../../../components/ui/Input'
import { Skeleton } from '../../../components/ui/Skeleton'
import { Textarea } from '../../../components/ui/Textarea'
import { useToast } from '../../../components/ui/useToast'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import { formatMoney, formatQuantity } from '../../../lib/format'
import { queryKeys } from '../../../lib/query-keys'
import type { CheckoutPayload } from '../../../lib/types'
import { useCurrentUser } from '../../auth/hooks'
import { useCart } from '../../cart/hooks'
import { usePlaceOrder } from '../hooks'
import { CHECKOUT_FIELD_NAMES, checkoutSchema, type CheckoutFormValues } from '../schemas'

function CheckoutSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14"
    >
      <span className="sr-only">Loading checkout…</span>
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-3 h-11 w-52" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Skeleton className="h-[34rem] rounded-3xl" />
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    </div>
  )
}

export function CheckoutPage() {
  useDocumentTitle('Checkout')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { notify } = useToast()
  const { data: user } = useCurrentUser()
  const cartQuery = useCart(true)
  const placeOrder = usePlaceOrder()
  const [formError, setFormError] = useState<string | null>(null)
  const [errorLink, setErrorLink] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      shipping_name: user?.name ?? '',
      shipping_phone: '',
      shipping_address_line1: '',
      shipping_address_line2: '',
      shipping_city: '',
      shipping_state: '',
      shipping_postal_code: '',
      shipping_country: '',
      customer_note: '',
      payment_method: 'cod',
    },
  })

  if (cartQuery.isPending) {
    return <CheckoutSkeleton />
  }

  if (cartQuery.isError) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 lg:py-24">
        <ErrorState
          title="We could not load checkout"
          message={
            isApiError(cartQuery.error)
              ? cartQuery.error.message
              : 'Something went wrong while preparing your order. Please try again.'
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
          Checkout
        </h1>
        <EmptyState
          className="mt-8 border-solid bg-surface"
          icon={<ShoppingBag className="size-7" />}
          title="Your bag is empty"
          description="Add a piece or two to your bag, then come back here to finish your order."
          action={
            <Link to="/products" className={buttonClasses({ size: 'lg' })}>
              Explore the collection
            </Link>
          }
        />
      </div>
    )
  }

  if (cart.has_unavailable_items) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6 lg:py-20">
        <h1 className="text-center font-display text-4xl font-medium tracking-tight text-ink sm:text-5xl">
          Checkout
        </h1>
        <EmptyState
          className="mt-8 border-solid bg-surface"
          icon={<TriangleAlert className="size-7 text-amber-700" />}
          title="Your bag needs a quick fix"
          description="One or more pieces in your bag are unavailable. Remove them from your bag, then continue to checkout."
          action={
            <Link to="/cart" className={buttonClasses({ size: 'lg' })}>
              Review your bag
            </Link>
          }
        />
      </div>
    )
  }

  const onSubmit = (values: CheckoutFormValues) => {
    setFormError(null)
    setErrorLink(null)

    const payload: CheckoutPayload = {
      shipping_name: values.shipping_name,
      shipping_phone: values.shipping_phone,
      shipping_address_line1: values.shipping_address_line1,
      shipping_address_line2: values.shipping_address_line2 || undefined,
      shipping_city: values.shipping_city,
      shipping_state: values.shipping_state,
      shipping_postal_code: values.shipping_postal_code,
      shipping_country: values.shipping_country.toUpperCase(),
      customer_note: values.customer_note || undefined,
      payment_method: 'cod',
    }

    placeOrder.mutate(payload, {
      onSuccess: (order) => {
        notify({
          tone: 'success',
          title: 'Order placed',
          message: `Thank you — order ${order.order_number} is confirmed.`,
        })
        void navigate(`/account/orders/${order.id}`, {
          replace: true,
          state: { justPlaced: true },
        })
      },
      onError: (error) => {
        if (!isApiError(error)) {
          setFormError('Something unexpected happened while placing your order. Please try again.')
          return
        }

        if (error.status === 401) {
          void navigate('/login?redirect=%2Fcheckout', { replace: true })
          return
        }

        let mapped = false

        for (const field of CHECKOUT_FIELD_NAMES) {
          const message = error.firstError(field)
          if (message) {
            setError(field, { type: 'server', message }, { shouldFocus: !mapped })
            mapped = true
          }
        }

        setFormError(error.message)

        if (
          error.status === 409 ||
          error.code === 'insufficient_stock' ||
          error.code === 'cart_empty'
        ) {
          setErrorLink('/cart')
          void queryClient.invalidateQueries({ queryKey: queryKeys.cart })
        }
      },
    })
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <Link
        to="/cart"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full text-sm font-semibold text-ink-soft transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to bag
      </Link>

      <div className="mt-4 max-w-2xl">
        <p className="text-[0.7rem] font-bold tracking-[0.18em] text-clay-700 uppercase">
          Secure checkout
        </p>
        <h1 className="mt-2 font-display text-4xl font-medium tracking-tight text-ink sm:text-5xl">
          Checkout
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
          Tell us where to send your order. You will pay in cash when it arrives — no card details
          needed.
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-10">
        <form
          onSubmit={(event) => {
            void handleSubmit(onSubmit)(event)
          }}
          noValidate
          className="order-2 space-y-6 lg:order-1"
          aria-label="Checkout details"
        >
          {formError ? (
            <Alert
              tone="error"
              title="We could not place your order"
              action={
                errorLink ? (
                  <Link
                    to={errorLink}
                    className="inline-flex min-h-9 items-center rounded-full bg-white/70 px-3 text-xs font-semibold underline underline-offset-2"
                  >
                    Review bag
                  </Link>
                ) : undefined
              }
            >
              {formError}
            </Alert>
          ) : null}

          <section className="rounded-3xl border border-line bg-surface p-5 shadow-[0_24px_60px_-48px_rgba(23,22,20,0.35)] sm:p-7">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-50 font-display text-lg font-semibold text-accent-700">
                1
              </span>
              <div>
                <h2 className="font-display text-2xl font-medium tracking-tight text-ink">
                  Shipping details
                </h2>
                <p className="mt-1 text-sm text-muted">
                  We will use these details to deliver your order and keep you updated.
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <Input
                label="Full name"
                autoComplete="shipping name"
                placeholder="Maya Collins"
                containerClassName="sm:col-span-2"
                error={errors.shipping_name?.message}
                required
                {...register('shipping_name')}
              />

              <Input
                label="Phone number"
                type="tel"
                autoComplete="tel"
                placeholder="+1 555 014 2020"
                hint="For delivery coordination only."
                containerClassName="sm:col-span-2"
                error={errors.shipping_phone?.message}
                required
                {...register('shipping_phone')}
              />

              <Input
                label="Street address"
                autoComplete="address-line1"
                placeholder="24 Mercer Street"
                containerClassName="sm:col-span-2"
                error={errors.shipping_address_line1?.message}
                required
                {...register('shipping_address_line1')}
              />

              <Input
                label="Apartment, suite, etc. (optional)"
                autoComplete="address-line2"
                placeholder="Apt 4B"
                containerClassName="sm:col-span-2"
                error={errors.shipping_address_line2?.message}
                {...register('shipping_address_line2')}
              />

              <Input
                label="City"
                autoComplete="address-level2"
                placeholder="Portland"
                error={errors.shipping_city?.message}
                required
                {...register('shipping_city')}
              />

              <Input
                label="State or region"
                autoComplete="address-level1"
                placeholder="Oregon"
                error={errors.shipping_state?.message}
                required
                {...register('shipping_state')}
              />

              <Input
                label="Postal code"
                autoComplete="postal-code"
                placeholder="97204"
                error={errors.shipping_postal_code?.message}
                required
                {...register('shipping_postal_code')}
              />

              <Input
                label="Country code"
                autoComplete="country"
                placeholder="US"
                maxLength={2}
                autoCapitalize="characters"
                hint="Two-letter code, e.g. US."
                className="uppercase"
                error={errors.shipping_country?.message}
                required
                {...register('shipping_country')}
              />
            </div>
          </section>

          <section className="rounded-3xl border border-line bg-surface p-5 shadow-[0_24px_60px_-48px_rgba(23,22,20,0.35)] sm:p-7">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-50 font-display text-lg font-semibold text-accent-700">
                2
              </span>
              <div>
                <h2 className="font-display text-2xl font-medium tracking-tight text-ink">
                  Payment
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Veyra currently offers one simple, secure way to pay.
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border-2 border-accent-600 bg-accent-50/60 p-4 sm:p-5">
              <div className="flex items-start gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-600 text-white">
                  <Banknote className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">Cash on delivery</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                    Pay in cash when your order arrives at your door. Your order is placed now and
                    nothing is charged today.
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-accent-600 bg-surface"
                >
                  <span className="size-2.5 rounded-full bg-accent-600" />
                </span>
              </div>
              <input type="hidden" {...register('payment_method')} />
              {errors.payment_method?.message ? (
                <p role="alert" className="mt-3 text-sm font-medium text-danger-700">
                  {errors.payment_method.message}
                </p>
              ) : null}
            </div>
          </section>

          <section className="rounded-3xl border border-line bg-surface p-5 shadow-[0_24px_60px_-48px_rgba(23,22,20,0.35)] sm:p-7">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-50 font-display text-lg font-semibold text-accent-700">
                3
              </span>
              <div>
                <h2 className="font-display text-2xl font-medium tracking-tight text-ink">
                  Order note
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Optional — delivery instructions or a little context for our studio team.
                </p>
              </div>
            </div>

            <Textarea
              label="Note for your order (optional)"
              placeholder="Leave with the front desk, gift note, delivery timing…"
              rows={4}
              containerClassName="mt-6"
              error={errors.customer_note?.message}
              {...register('customer_note')}
            />
          </section>

          <div className="space-y-3">
            <Button
              type="submit"
              size="lg"
              fullWidth
              isLoading={placeOrder.isPending}
              loadingLabel="Placing your order…"
            >
              Place order · {formatMoney(cart.total_cents, cart.currency)}
            </Button>
            <p className="flex items-start justify-center gap-2 text-center text-xs leading-relaxed text-muted">
              <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              By placing your order you agree to pay {formatMoney(
                cart.total_cents,
                cart.currency,
              )}{' '}
              in cash on delivery.
            </p>
          </div>
        </form>

        <aside aria-label="Order summary" className="order-1 lg:sticky lg:top-28 lg:order-2">
          <div className="rounded-3xl border border-line bg-surface p-6 shadow-[0_24px_60px_-42px_rgba(23,22,20,0.4)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-medium tracking-tight text-ink">
                  Your order
                </h2>
                <p className="mt-1 text-sm text-muted">
                  {formatQuantity(cart.total_quantity, 'piece')} in your bag
                </p>
              </div>
              <Link
                to="/cart"
                className="inline-flex min-h-9 items-center rounded-full text-xs font-semibold text-accent-700 underline decoration-accent-700/30 underline-offset-2 hover:decoration-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
              >
                Edit bag
              </Link>
            </div>

            <ul className="mt-5 divide-y divide-line border-y border-line">
              {cart.items.map((item) => (
                <li key={item.id} className="flex gap-3 py-3.5">
                  <ProductImage
                    src={item.product.primary_image_url}
                    alt={item.product.name}
                    className="size-16 shrink-0 rounded-xl border border-line"
                    compactPlaceholder
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug font-semibold text-ink">
                      {item.product.name}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Qty {item.quantity} · {formatMoney(item.unit_price_cents, cart.currency)} each
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                    {formatMoney(item.line_total_cents, cart.currency)}
                  </p>
                </li>
              ))}
            </ul>

            <dl className="mt-4 space-y-2.5 text-sm">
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

            <p className="mt-5 flex items-start gap-2 rounded-2xl bg-sand/70 px-4 py-3 text-xs leading-relaxed text-ink-soft">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent-700" aria-hidden="true" />
              Totals are confirmed securely by our store when you place your order. Shipping is free
              on orders of {formatMoney(cart.free_shipping_threshold_cents, cart.currency)} or more.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
