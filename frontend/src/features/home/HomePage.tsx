import { ArrowRight, ArrowUpRight, Banknote, Leaf, PackageCheck, Sparkles } from 'lucide-react'
import { Link } from 'react-router'
import { ProductCard } from '../../components/product/ProductCard'
import { ProductGridSkeleton } from '../../components/product/ProductGridSkeleton'
import { ProductPlaceholder } from '../../components/product/ProductPlaceholder'
import { EmptyState } from '../../components/ui/EmptyState'
import { ErrorState } from '../../components/ui/ErrorState'
import { Skeleton } from '../../components/ui/Skeleton'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatQuantity } from '../../lib/format'
import { useCategories } from '../categories/hooks'
import { useProducts } from '../products/hooks'

const VALUES = [
  {
    Icon: Banknote,
    title: 'Cash on delivery',
    copy: 'No card details needed. Pay when your parcel reaches your door.',
  },
  {
    Icon: PackageCheck,
    title: 'Free shipping over $100',
    copy: 'Thoughtfully packed, tracked door to door, and free on larger orders.',
  },
  {
    Icon: Leaf,
    title: 'Fewer, better things',
    copy: 'A tight collection of useful objects chosen to earn their place.',
  },
] as const

const FEATURED_GRID_CLASSES =
  'grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-3'

export function HomePage() {
  useDocumentTitle('Considered goods for everyday living')
  const categoriesQuery = useCategories()
  const featuredQuery = useProducts({ featured: true, per_page: 4 })

  const categories = categoriesQuery.data ?? []
  const featured = featuredQuery.data?.data ?? []

  return (
    <div>
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -right-40 -z-0 size-[34rem] rounded-full bg-accent-100/60 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 -left-32 -z-0 size-[26rem] rounded-full bg-clay-50 blur-3xl"
        />

        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-12 px-4 pt-12 pb-16 sm:px-6 sm:pt-16 sm:pb-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:px-8 lg:pt-20 lg:pb-28">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-accent-600/15 bg-accent-50 px-3.5 py-1.5 text-[0.7rem] font-bold tracking-[0.16em] text-accent-700 uppercase">
              <Sparkles className="size-3.5" aria-hidden="true" />
              The everyday edit
            </p>
            <h1 className="mt-6 font-display text-[2.65rem] leading-[1.02] font-medium tracking-[-0.03em] text-ink text-balance sm:text-6xl lg:text-[4.4rem]">
              Objects that make a house feel like yours.
            </h1>
            <p className="mt-6 max-w-lg text-base leading-relaxed text-ink-soft sm:text-lg">
              Warm light, honest materials, and quiet details. Veyra is a small collection of
              considered pieces for slower mornings, focused work, and easy evenings in.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                to="/products"
                className="inline-flex h-13 items-center justify-center gap-2 rounded-full bg-accent-600 px-7 text-base font-semibold text-white transition-colors hover:bg-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
              >
                Shop the collection
                <ArrowRight className="size-4.5" aria-hidden="true" />
              </Link>
              <Link
                to="/products?featured=1"
                className="inline-flex h-13 items-center justify-center rounded-full border border-ink/15 bg-surface px-7 text-base font-semibold text-ink transition-colors hover:border-ink/35 hover:bg-sand/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
              >
                See the featured edit
              </Link>
            </div>

            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-6">
              <div>
                <dt className="text-[0.68rem] font-bold tracking-[0.15em] text-muted uppercase">
                  Delivery
                </dt>
                <dd className="mt-1 text-sm font-semibold text-ink">Free over $100</dd>
              </div>
              <div>
                <dt className="text-[0.68rem] font-bold tracking-[0.15em] text-muted uppercase">
                  Payment
                </dt>
                <dd className="mt-1 text-sm font-semibold text-ink">Cash on delivery</dd>
              </div>
              <div>
                <dt className="text-[0.68rem] font-bold tracking-[0.15em] text-muted uppercase">
                  Collection
                </dt>
                <dd className="mt-1 text-sm font-semibold text-ink">
                  {categoriesQuery.data
                    ? formatQuantity(categories.length, 'category', 'categories')
                    : 'Curated'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="relative mx-auto w-full max-w-md pb-8 sm:max-w-lg lg:max-w-none">
            <Link
              to="/products?category=lighting"
              className="group block overflow-hidden rounded-[2rem] border border-white/60 shadow-[0_32px_80px_-40px_rgba(23,22,20,0.55)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-600"
            >
              <div className="relative aspect-[4/5] sm:aspect-[5/5] lg:aspect-[4/5]">
                <ProductPlaceholder categorySlug="lighting" categoryName="Lighting" />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-ink/70 via-ink/20 to-transparent p-6 pt-20 text-white sm:p-7">
                  <div>
                    <p className="text-[0.68rem] font-bold tracking-[0.2em] text-white/70 uppercase">
                      The lighting edit
                    </p>
                    <p className="mt-1.5 font-display text-2xl leading-tight font-medium sm:text-3xl">
                      Warm light for slower evenings.
                    </p>
                  </div>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/90 text-ink transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                    <ArrowUpRight className="size-5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Link>

            <Link
              to="/products?category=home-textiles"
              className="absolute -bottom-2 -left-3 hidden w-44 overflow-hidden rounded-2xl border-4 border-canvas bg-surface shadow-[0_24px_55px_-25px_rgba(23,22,20,0.5)] transition-transform hover:-translate-y-1 sm:block lg:-left-10 lg:w-52"
            >
              <div className="aspect-[4/3]">
                <ProductPlaceholder categorySlug="home-textiles" compact />
              </div>
              <div className="flex items-center justify-between gap-2 px-4 py-3">
                <div>
                  <p className="text-[0.62rem] font-bold tracking-[0.16em] text-muted uppercase">
                    Home textiles
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">Soft everyday layers</p>
                </div>
                <ArrowUpRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
              </div>
            </Link>

            <div className="absolute -top-4 right-5 rounded-2xl border border-line bg-surface/95 px-4 py-3 shadow-[0_18px_45px_-25px_rgba(23,22,20,0.45)] backdrop-blur-sm sm:right-7">
              <p className="text-[0.62rem] font-bold tracking-[0.16em] text-muted uppercase">
                Made for daily rituals
              </p>
              <p className="mt-0.5 font-display text-lg font-medium text-ink">Quietly useful.</p>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Why shop with Veyra" className="border-y border-line bg-surface">
        <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-10 sm:grid-cols-3 sm:px-6 lg:gap-12 lg:px-8 lg:py-12">
          {VALUES.map(({ Icon, title, copy }) => (
            <div key={title} className="flex gap-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-50 text-accent-700">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-ink">{title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted">{copy}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className="text-[0.7rem] font-bold tracking-[0.18em] text-clay-700 uppercase">
              Browse by room
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink sm:text-4xl">
              Find your starting point.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
              Five small collections, each built around the way a space is actually used.
            </p>
          </div>
          <Link
            to="/products"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent-700 underline decoration-accent-700/25 underline-offset-4 transition-colors hover:decoration-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
          >
            Browse everything
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-8">
          {categoriesQuery.isPending ? (
            <div
              role="status"
              aria-live="polite"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <span className="sr-only">Loading categories…</span>
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton
                  key={index}
                  className={
                    index === 0
                      ? 'h-80 rounded-3xl sm:col-span-2 lg:col-span-1 lg:row-span-2 lg:h-full'
                      : 'h-80 rounded-3xl lg:h-60'
                  }
                />
              ))}
            </div>
          ) : categoriesQuery.isError ? (
            <ErrorState
              compact
              title="Categories are taking a moment"
              message="We could not load the collections right now."
              onRetry={() => void categoriesQuery.refetch()}
            />
          ) : categories.length === 0 ? (
            <EmptyState
              title="Collections are being rearranged"
              description="Our rooms are briefly offline while we restock. Browse the full collection in the meantime."
              action={
                <Link
                  to="/products"
                  className="inline-flex h-12 items-center rounded-full bg-accent-600 px-6 text-sm font-semibold text-white hover:bg-accent-700"
                >
                  Shop all products
                </Link>
              }
            />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((category, index) => (
                <li
                  key={category.id}
                  className={index === 0 ? 'sm:col-span-2 lg:col-span-1 lg:row-span-2' : undefined}
                >
                  <Link
                    to={`/products?category=${encodeURIComponent(category.slug)}`}
                    className="group flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-surface transition-all duration-200 hover:-translate-y-0.5 hover:border-ink/20 hover:shadow-[0_24px_50px_-32px_rgba(23,22,20,0.4)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-600"
                  >
                    <div
                      className={
                        index === 0
                          ? 'relative h-56 overflow-hidden sm:h-64 lg:h-auto lg:min-h-0 lg:flex-1'
                          : 'relative h-44 overflow-hidden lg:h-40'
                      }
                    >
                      <ProductPlaceholder
                        categorySlug={category.slug}
                        categoryName={category.name}
                        compact
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4 p-5">
                      <div className="min-w-0">
                        <h3 className="font-display text-xl font-medium tracking-tight text-ink group-hover:text-accent-700 sm:text-2xl">
                          {category.name}
                        </h3>
                        <p className="mt-1 text-sm text-muted">
                          {formatQuantity(category.products_count, 'piece')}
                        </p>
                      </div>
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sand text-ink transition-colors group-hover:bg-accent-600 group-hover:text-white">
                        <ArrowUpRight className="size-4.5" aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <p className="text-[0.7rem] font-bold tracking-[0.18em] text-clay-700 uppercase">
                Featured this season
              </p>
              <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink sm:text-4xl">
                The pieces we keep reaching for.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
                A short edit of Veyra favourites — warm, tactile, and made to be used every day.
              </p>
            </div>
            <Link
              to="/products?featured=1"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent-700 underline decoration-accent-700/25 underline-offset-4 transition-colors hover:decoration-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              View featured pieces
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-9">
            {featuredQuery.isPending ? (
              <ProductGridSkeleton count={3} className={FEATURED_GRID_CLASSES} />
            ) : featuredQuery.isError ? (
              <ErrorState
                compact
                title="The edit is hiding"
                message="We could not load featured products right now."
                onRetry={() => void featuredQuery.refetch()}
              />
            ) : featured.length === 0 ? (
              <EmptyState
                title="A new edit is on its way"
                description="There are no featured pieces right now. Browse the full collection in the meantime."
                action={
                  <Link
                    to="/products"
                    className="inline-flex h-12 items-center rounded-full bg-accent-600 px-6 text-sm font-semibold text-white hover:bg-accent-700"
                  >
                    Shop all products
                  </Link>
                }
              />
            ) : (
              <ul className={FEATURED_GRID_CLASSES}>
                {featured.map((product, index) => (
                  <li key={product.id}>
                    <ProductCard product={product} priority={index < 2} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="grid items-center gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16">
          <div className="relative order-2 mx-auto w-full max-w-lg overflow-hidden rounded-[2rem] lg:order-1">
            <div className="aspect-[5/4]">
              <ProductPlaceholder categorySlug="workspace" categoryName="Workspace" />
            </div>
          </div>

          <div className="order-1 max-w-xl lg:order-2">
            <p className="text-[0.7rem] font-bold tracking-[0.18em] text-clay-700 uppercase">
              The Veyra point of view
            </p>
            <h2 className="mt-3 font-display text-3xl leading-[1.08] font-medium tracking-tight text-ink text-balance sm:text-4xl lg:text-[2.75rem]">
              Designed to be lived with, not just looked at.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-ink-soft">
              We look for pieces that get better with use: leather that softens, linen that drapes,
              wood that tells the story of every meal. No trend cycles, no clutter — just things
              that make the everyday feel a little more considered.
            </p>

            <ul className="mt-8 grid gap-5 border-t border-line pt-7 sm:grid-cols-2">
              <li>
                <p className="font-display text-xl font-medium text-ink">Materials that age well</p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  Honest finishes and tactile surfaces that feel better the longer they stay.
                </p>
              </li>
              <li>
                <p className="font-display text-xl font-medium text-ink">Simple, fair checkout</p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  Clear prices, one payment method, and free delivery once your bag reaches $100.
                </p>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8 lg:pb-24">
        <div className="relative overflow-hidden rounded-[2rem] bg-ink px-6 py-12 text-canvas sm:px-10 sm:py-16 lg:px-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-accent-600/35 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 size-64 rounded-full bg-clay-600/25 blur-3xl"
          />
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="text-[0.7rem] font-bold tracking-[0.18em] text-canvas/55 uppercase">
                Start with one good thing
              </p>
              <h2 className="mt-3 font-display text-3xl leading-[1.08] font-medium tracking-tight text-balance sm:text-4xl lg:text-[2.75rem]">
                Find something worth keeping.
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-canvas/70 sm:text-base">
                Browse the full collection — twelve considered pieces across lighting, textiles,
                kitchen, workspace, and everyday accessories.
              </p>
            </div>
            <Link
              to="/products"
              className="inline-flex h-13 shrink-0 items-center justify-center gap-2 rounded-full bg-canvas px-7 text-base font-semibold text-ink transition-colors hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-canvas/70"
            >
              Shop all products
              <ArrowRight className="size-4.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
