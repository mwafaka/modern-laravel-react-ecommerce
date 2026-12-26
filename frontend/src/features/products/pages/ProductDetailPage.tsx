import {
  Banknote,
  ChevronRight,
  Lock,
  PackageCheck,
  PackageOpen,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PriceTag } from '../../../components/product/PriceTag'
import { ProductGallery } from '../../../components/product/ProductGallery'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { QuantitySelector } from '../../../components/ui/QuantitySelector'
import { Skeleton } from '../../../components/ui/Skeleton'
import { useToast } from '../../../components/ui/useToast'
import { useDocumentTitle } from '../../../hooks/useDocumentTitle'
import { isApiError } from '../../../lib/errors'
import type { Product } from '../../../lib/types'
import { useCurrentUser } from '../../auth/hooks'
import { useAddToCart } from '../../cart/hooks'
import { useProduct } from '../hooks'

const PERKS = [
  { Icon: Banknote, label: 'Cash on delivery — pay when it arrives' },
  { Icon: PackageCheck, label: 'Free shipping on orders over $100' },
  { Icon: ShieldCheck, label: 'Private account checkout — your details stay with us' },
] as const

function StockNote({ product }: { product: Product }) {
  if (!product.in_stock) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-stone-100 px-3 py-1 text-xs font-bold tracking-wide text-stone-700 uppercase ring-1 ring-stone-500/20 ring-inset">
        <span className="size-1.5 rounded-full bg-stone-500" aria-hidden="true" />
        Out of stock
      </span>
    )
  }

  if (product.stock_quantity <= 5) {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold tracking-wide text-amber-900 uppercase ring-1 ring-amber-700/20 ring-inset">
        <span className="size-1.5 rounded-full bg-amber-600" aria-hidden="true" />
        Only {product.stock_quantity} left
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-accent-50 px-3 py-1 text-xs font-bold tracking-wide text-accent-900 uppercase ring-1 ring-accent-600/20 ring-inset">
      <span className="size-1.5 rounded-full bg-accent-600" aria-hidden="true" />
      In stock
    </span>
  )
}

function ProductDetailSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-16"
    >
      <span className="sr-only">Loading product details…</span>
      <Skeleton className="h-4 w-64" />
      <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-16">
        <Skeleton className="aspect-square w-full rounded-3xl" />
        <div className="space-y-5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-8 w-40" />
          <div className="space-y-2.5 pt-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <Skeleton className="h-12 w-48 rounded-full" />
          <Skeleton className="h-13 w-full rounded-full" />
          <div className="space-y-3 border-t border-line pt-6">
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-52" />
          </div>
        </div>
      </div>
    </div>
  )
}

function ProductDetail({ slug }: { slug: string }) {
  const navigate = useNavigate()
  const { notify } = useToast()
  const { data: user } = useCurrentUser()
  const productQuery = useProduct(slug)
  const addToCart = useAddToCart()
  const [quantity, setQuantity] = useState(1)
  const [addError, setAddError] = useState<string | null>(null)
  const [addedQuantity, setAddedQuantity] = useState<number | null>(null)

  const product = productQuery.data
  useDocumentTitle(product ? product.name : 'Product')

  if (productQuery.isPending) {
    return <ProductDetailSkeleton />
  }

  if (productQuery.isError) {
    const notFound = isApiError(productQuery.error) && productQuery.error.status === 404

    if (notFound) {
      return (
        <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 lg:py-24">
          <EmptyState
            icon={<PackageOpen className="size-7" />}
            title="This piece is no longer available"
            description="It may have sold out or been retired from the collection. There are plenty of other considered pieces waiting in the shop."
            action={
              <Link
                to="/products"
                className="inline-flex h-12 items-center rounded-full bg-accent-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
              >
                Browse the collection
              </Link>
            }
          />
        </div>
      )
    }

    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 lg:py-24">
        <ErrorState
          title="We could not load this product"
          message={
            isApiError(productQuery.error)
              ? productQuery.error.message
              : 'Something went wrong while fetching this product. Please try again.'
          }
          onRetry={() => void productQuery.refetch()}
        />
      </div>
    )
  }

  if (!product) {
    return null
  }

  const maxQuantity = Math.max(1, Math.min(99, product.stock_quantity))
  const canBuy = product.in_stock && product.stock_quantity > 0
  const redirectTarget = `/products/${product.slug}`

  const handleAddToCart = () => {
    setAddError(null)
    setAddedQuantity(null)

    if (!user) {
      void navigate(`/login?redirect=${encodeURIComponent(redirectTarget)}`)
      return
    }

    const safeQuantity = Math.min(Math.max(1, quantity), maxQuantity)

    addToCart.mutate(
      { productId: product.id, quantity: safeQuantity },
      {
        onSuccess: () => {
          setAddedQuantity(safeQuantity)
          notify({
            tone: 'success',
            title: 'Added to your bag',
            message: `${safeQuantity} × ${product.name} is waiting in your bag.`,
          })
        },
        onError: (error) => {
          if (isApiError(error) && error.status === 401) {
            void navigate(`/login?redirect=${encodeURIComponent(redirectTarget)}`)
            return
          }

          setAddError(
            isApiError(error)
              ? error.message
              : 'We could not add this piece to your bag. Please try again.',
          )
        },
      },
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-14">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-muted sm:text-sm">
          <li>
            <Link
              to="/"
              className="inline-flex min-h-8 items-center rounded-full px-1.5 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              Home
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3.5" />
          </li>
          <li>
            <Link
              to="/products"
              className="inline-flex min-h-8 items-center rounded-full px-1.5 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              Shop
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3.5" />
          </li>
          <li>
            <Link
              to={`/products?category=${encodeURIComponent(product.category.slug)}`}
              className="inline-flex min-h-8 items-center rounded-full px-1.5 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              {product.category.name}
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="size-3.5" />
          </li>
          <li aria-current="page" className="max-w-[14rem] truncate px-1.5 text-ink sm:max-w-xs">
            {product.name}
          </li>
        </ol>
      </nav>

      <div className="mt-7 grid gap-10 lg:grid-cols-[1.02fr_0.98fr] lg:items-start lg:gap-14 xl:gap-20">
        <div className="lg:sticky lg:top-28">
          <ProductGallery
            images={product.images}
            productName={product.name}
            categorySlug={product.category.slug}
            categoryName={product.category.name}
          />
        </div>

        <div className="min-w-0">
          <Link
            to={`/products?category=${encodeURIComponent(product.category.slug)}`}
            className="inline-flex min-h-8 items-center rounded-full text-[0.7rem] font-bold tracking-[0.18em] text-clay-700 uppercase transition-colors hover:text-clay-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-600"
          >
            {product.category.name}
          </Link>

          <h1 className="mt-2 font-display text-4xl leading-[1.05] font-medium tracking-tight text-ink sm:text-5xl">
            {product.name}
          </h1>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <PriceTag
              priceCents={product.price_cents}
              compareAtPriceCents={product.compare_at_price_cents}
              currency={product.currency}
              size="lg"
              showDiscount
            />
          </div>

          <p className="mt-2 text-xs font-medium tracking-wide text-muted">
            SKU {product.sku}
            {product.is_featured ? ' · Studio favourite' : ''}
          </p>

          <p className="mt-6 text-[0.95rem] leading-relaxed whitespace-pre-line text-ink-soft sm:text-base">
            {product.description}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3 border-y border-line py-5">
            <StockNote product={product} />
            {canBuy ? (
              <span className="text-xs text-muted">
                {product.stock_quantity <= 5
                  ? 'Ready to ship while it lasts'
                  : 'Ready to ship from our studio'}
              </span>
            ) : (
              <span className="text-xs text-muted">Check back soon or explore other pieces</span>
            )}
          </div>

          <div className="mt-6 space-y-4">
            {canBuy ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-ink">Quantity</span>
                  <QuantitySelector
                    value={Math.min(quantity, maxQuantity)}
                    onChange={setQuantity}
                    min={1}
                    max={maxQuantity}
                    disabled={addToCart.isPending}
                    label="Quantity"
                  />
                </div>
                <Button
                  size="lg"
                  fullWidth
                  className="sm:flex-1"
                  onClick={handleAddToCart}
                  isLoading={addToCart.isPending}
                  loadingLabel="Adding to bag…"
                >
                  <ShoppingBag className="size-4.5" aria-hidden="true" />
                  Add to bag
                </Button>
              </div>
            ) : (
              <Button size="lg" fullWidth disabled>
                Out of stock
              </Button>
            )}

            {!user && canBuy ? (
              <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
                <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                You will be asked to sign in first, then brought straight back to this piece.
              </p>
            ) : null}

            {addError ? (
              <Alert tone="error" title="Could not add to bag">
                {addError}
              </Alert>
            ) : null}

            {addedQuantity !== null ? (
              <Alert tone="success" title="Added to your bag">
                <span>
                  {addedQuantity} × {product.name} is in your bag.{' '}
                  <Link
                    to="/cart"
                    className="font-semibold underline decoration-accent-700/40 underline-offset-2 hover:decoration-accent-700"
                  >
                    View your bag
                  </Link>
                </span>
              </Alert>
            ) : null}
          </div>

          <dl className="mt-8 grid gap-2.5 rounded-2xl border border-line bg-surface p-5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">SKU</dt>
              <dd className="font-medium text-ink">{product.sku}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Category</dt>
              <dd className="font-medium text-ink">{product.category.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Availability</dt>
              <dd className="font-medium text-ink">
                {canBuy ? `${product.stock_quantity} in stock` : 'Out of stock'}
              </dd>
            </div>
          </dl>

          <ul className="mt-7 space-y-3">
            {PERKS.map(({ Icon, label }) => (
              <li key={label} className="flex items-center gap-3 text-sm text-ink-soft">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-50 text-accent-700">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>()

  if (!slug) {
    return null
  }

  return <ProductDetail key={slug} slug={slug} />
}
