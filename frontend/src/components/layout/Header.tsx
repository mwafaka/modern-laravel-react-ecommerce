import {
  ArrowRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShoppingBag,
  UserRound,
} from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink } from 'react-router'
import { useCurrentUser, useLogout } from '../../features/auth/hooks'
import { useCart } from '../../features/cart/hooks'
import { useCategories } from '../../features/categories/hooks'
import { isApiError } from '../../lib/errors'
import { cn, firstName } from '../../lib/utils'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/useToast'
import { BrandMark } from './BrandMark'

function cartLabel(count: number): string {
  if (count <= 0) {
    return 'Shopping bag, empty'
  }

  return `Shopping bag, ${count} ${count === 1 ? 'item' : 'items'}`
}

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { data: user } = useCurrentUser()
  const { data: cart } = useCart(Boolean(user))
  const { data: categories } = useCategories()
  const logout = useLogout()
  const { notify } = useToast()

  const cartCount = user ? (cart?.total_quantity ?? 0) : 0
  const navCategories = (categories ?? []).slice(0, 3)

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        setMenuOpen(false)
        notify({ tone: 'success', message: 'You have been signed out.' })
      },
      onError: (error) => {
        notify({
          tone: 'error',
          message: isApiError(error)
            ? error.message
            : 'We could not sign you out. Please try again.',
        })
      },
    })
  }

  const closeMenu = () => setMenuOpen(false)

  return (
    <>
      <div className="bg-ink px-4 py-2 text-center text-[0.7rem] font-medium tracking-wide text-canvas/90 sm:text-xs">
        Complimentary shipping on orders over $100
        <span aria-hidden="true" className="mx-2 text-canvas/40">
          ·
        </span>
        Cash on delivery
      </div>

      <header className="sticky top-0 z-40 border-b border-line/80 bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex h-[4.5rem] w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <BrandMark onClick={closeMenu} />

          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
            <NavLink
              to="/products"
              end
              className={({ isActive }) =>
                cn(
                  'inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600',
                  isActive ? 'bg-sand text-ink' : 'text-ink-soft hover:bg-sand/70 hover:text-ink',
                )
              }
            >
              Shop all
            </NavLink>

            {navCategories.map((category) => (
              <Link
                key={category.id}
                to={`/products?category=${encodeURIComponent(category.slug)}`}
                className="inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-medium text-ink-soft transition-colors hover:bg-sand/70 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
              >
                {category.name}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link
              to="/cart"
              aria-label={cartLabel(cartCount)}
              className="relative inline-flex size-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              <ShoppingBag className="size-5" aria-hidden="true" />
              {cartCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-clay-600 px-1 text-[0.65rem] leading-none font-bold text-white ring-2 ring-canvas"
                >
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              ) : null}
            </Link>

            {user ? (
              <div className="hidden items-center gap-1 lg:flex">
                {user.role === 'admin' ? (
                  <Link
                    to="/admin/dashboard"
                    className="inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-sm font-semibold text-accent-700 transition-colors hover:bg-accent-50 hover:text-accent-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                  >
                    <LayoutDashboard className="size-4" aria-hidden="true" />
                    Admin
                  </Link>
                ) : null}
                <Link
                  to="/account/orders"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-sm font-medium text-ink-soft transition-colors hover:bg-sand/70 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                >
                  <Package className="size-4" aria-hidden="true" />
                  Orders
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={logout.isPending}
                  aria-label={`Sign out ${user.name}`}
                  title={`Sign out ${firstName(user.name)}`}
                  className="inline-flex size-11 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-sand hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 disabled:opacity-50"
                >
                  <LogOut className="size-4.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="hidden items-center gap-2 lg:flex">
                <Link
                  to="/login"
                  className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-ink transition-colors hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex h-11 items-center rounded-full bg-accent-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                >
                  Create account
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              aria-expanded={menuOpen}
              className="inline-flex size-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 lg:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <Modal
        open={menuOpen}
        onClose={closeMenu}
        title="Menu"
        description={user ? `Signed in as ${user.name}` : 'Considered goods for everyday living.'}
        side="right"
        closeLabel="Close menu"
      >
        <div className="flex h-full flex-col justify-between gap-8">
          <div className="space-y-7">
            <nav aria-label="Mobile" className="space-y-1">
              <p className="px-1 pb-2 text-[0.68rem] font-bold tracking-[0.18em] text-muted uppercase">
                Shop
              </p>
              <Link
                to="/products"
                onClick={closeMenu}
                className="flex min-h-12 items-center justify-between rounded-2xl bg-sand/70 px-4 text-base font-semibold text-ink transition-colors hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
              >
                Shop all
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              {(categories ?? []).map((category) => (
                <Link
                  key={category.id}
                  to={`/products?category=${encodeURIComponent(category.slug)}`}
                  onClick={closeMenu}
                  className="flex min-h-12 items-center justify-between rounded-2xl px-4 text-[0.95rem] font-medium text-ink-soft transition-colors hover:bg-sand/60 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                >
                  {category.name}
                  <span className="text-xs tabular-nums text-muted">{category.products_count}</span>
                </Link>
              ))}
            </nav>

            <div className="space-y-1 border-t border-line pt-6">
              <p className="px-1 pb-2 text-[0.68rem] font-bold tracking-[0.18em] text-muted uppercase">
                Account
              </p>
              {user ? (
                <>
                  {user.role === 'admin' ? (
                    <Link
                      to="/admin/dashboard"
                      onClick={closeMenu}
                      className="flex min-h-12 items-center gap-3 rounded-2xl px-4 text-[0.95rem] font-semibold text-accent-700 transition-colors hover:bg-accent-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                    >
                      <LayoutDashboard className="size-4.5" aria-hidden="true" />
                      Admin dashboard
                    </Link>
                  ) : null}
                  <Link
                    to="/account/orders"
                    onClick={closeMenu}
                    className="flex min-h-12 items-center gap-3 rounded-2xl px-4 text-[0.95rem] font-medium text-ink-soft transition-colors hover:bg-sand/60 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                  >
                    <Package className="size-4.5" aria-hidden="true" />
                    Your orders
                  </Link>
                  <Link
                    to="/cart"
                    onClick={closeMenu}
                    className="flex min-h-12 items-center gap-3 rounded-2xl px-4 text-[0.95rem] font-medium text-ink-soft transition-colors hover:bg-sand/60 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                  >
                    <ShoppingBag className="size-4.5" aria-hidden="true" />
                    Your bag
                    {cartCount > 0 ? (
                      <span className="ml-auto rounded-full bg-clay-50 px-2 py-0.5 text-xs font-bold text-clay-700">
                        {cartCount}
                      </span>
                    ) : null}
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={closeMenu}
                    className="flex min-h-12 items-center gap-3 rounded-2xl px-4 text-[0.95rem] font-medium text-ink-soft transition-colors hover:bg-sand/60 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                  >
                    <UserRound className="size-4.5" aria-hidden="true" />
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    onClick={closeMenu}
                    className="flex min-h-12 items-center gap-3 rounded-2xl px-4 text-[0.95rem] font-medium text-ink-soft transition-colors hover:bg-sand/60 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                  >
                    <UserRound className="size-4.5" aria-hidden="true" />
                    Create an account
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="space-y-3 border-t border-line pt-6">
            {user ? (
              <>
                <p className="px-1 text-sm text-muted">
                  Signed in as <span className="font-semibold text-ink">{user.name}</span>
                </p>
                <Button
                  variant="outline"
                  fullWidth
                  onClick={handleLogout}
                  isLoading={logout.isPending}
                  loadingLabel="Signing out…"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={closeMenu}
                  className="flex h-12 w-full items-center justify-center rounded-full border border-ink/15 bg-surface px-6 text-sm font-semibold text-ink transition-colors hover:bg-sand/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  onClick={closeMenu}
                  className="flex h-12 w-full items-center justify-center rounded-full bg-accent-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-accent-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
                >
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>
      </Modal>
    </>
  )
}
