import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'
import { useCurrentUser } from '../../features/auth/hooks'
import { useCategories } from '../../features/categories/hooks'
import { BrandMark } from './BrandMark'

const footerLinkClasses =
  'inline-flex min-h-10 items-center text-sm text-canvas/65 transition-colors hover:text-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-canvas/70'

export function Footer() {
  const { data: user } = useCurrentUser()
  const { data: categories } = useCategories()
  const year = new Date().getFullYear()

  return (
    <footer className="mt-auto bg-ink text-canvas">
      <div className="mx-auto grid w-full max-w-7xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:gap-10 lg:px-8 lg:py-20">
        <div className="max-w-sm">
          <BrandMark tone="light" className="text-canvas" />
          <p className="mt-5 font-display text-2xl leading-snug font-medium tracking-tight text-balance">
            Considered objects for slower mornings and fuller days.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-canvas/60">
            A small, thoughtful collection for the home — chosen for how they feel in the hand and
            how they live in a room.
          </p>
        </div>

        <div>
          <h2 className="text-xs font-bold tracking-[0.18em] text-canvas/50 uppercase">Shop</h2>
          <ul className="mt-4 space-y-1">
            <li>
              <Link to="/products" className={footerLinkClasses}>
                All products
              </Link>
            </li>
            <li>
              <Link to="/products?featured=1" className={footerLinkClasses}>
                Featured edit
              </Link>
            </li>
            {(categories ?? []).slice(0, 4).map((category) => (
              <li key={category.id}>
                <Link
                  to={`/products?category=${encodeURIComponent(category.slug)}`}
                  className={footerLinkClasses}
                >
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-xs font-bold tracking-[0.18em] text-canvas/50 uppercase">
            Your account
          </h2>
          <ul className="mt-4 space-y-1">
            <li>
              <Link to="/account/orders" className={footerLinkClasses}>
                Order history
              </Link>
            </li>
            <li>
              <Link to="/cart" className={footerLinkClasses}>
                Shopping bag
              </Link>
            </li>
            {user ? (
              <li className="pt-2 text-sm text-canvas/50">
                Signed in as <span className="font-semibold text-canvas/85">{user.name}</span>
              </li>
            ) : (
              <>
                <li>
                  <Link to="/login" className={footerLinkClasses}>
                    Sign in
                  </Link>
                </li>
                <li>
                  <Link to="/register" className={footerLinkClasses}>
                    Create an account
                  </Link>
                </li>
              </>
            )}
          </ul>
        </div>

        <div>
          <h2 className="text-xs font-bold tracking-[0.18em] text-canvas/50 uppercase">
            Good to know
          </h2>
          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-canvas/65">
            <li>Cash on delivery — pay when your order arrives.</li>
            <li>Complimentary shipping on orders of $100 or more.</li>
            <li>Packed with care and tracked from our studio to your door.</li>
          </ul>
          <Link
            to="/products"
            className="mt-5 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-canvas transition-colors hover:text-canvas/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-canvas/70"
          >
            Browse the collection
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="border-t border-canvas/10">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-canvas/65 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© {year} Veyra. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Considered goods for everyday living.</span>
            <span aria-hidden="true">·</span>
            <a
              href="/docs"
              className="inline-flex min-h-10 items-center underline underline-offset-2 transition-colors hover:text-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-canvas/70"
            >
              API docs
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
