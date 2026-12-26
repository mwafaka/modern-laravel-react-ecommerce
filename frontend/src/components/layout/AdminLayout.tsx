import {
  ArrowLeft,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Tags,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useCurrentUser, useLogout } from '../../features/auth/hooks'
import { isApiError } from '../../lib/errors'
import { cn, initials, scrollToTop } from '../../lib/utils'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/useToast'
import { RouteFocus } from './RouteFocus'

interface AdminNavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

const NAV_ITEMS: AdminNavItem[] = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/products', label: 'Products', icon: Package },
  { to: '/admin/categories', label: 'Categories', icon: Tags },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { to: '/admin/customers', label: 'Customers', icon: Users },
]

function currentSectionLabel(pathname: string): string {
  const active = NAV_ITEMS.find(
    (item) => pathname === item.to || pathname.startsWith(`${item.to}/`),
  )
  return active?.label ?? 'Admin console'
}

function AdminNavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Admin" className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex min-h-11 items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600',
                isActive
                  ? 'bg-accent-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-ink',
              )
            }
          >
            <Icon className="size-4.5 shrink-0" aria-hidden="true" />
            {item.label}
          </NavLink>
        )
      })}
    </nav>
  )
}

interface AdminAccountProps {
  onSignOut: () => void
  isSigningOut: boolean
}

function AdminAccount({ onSignOut, isSigningOut }: AdminAccountProps) {
  const { data: user } = useCurrentUser()

  if (!user) {
    return null
  }

  return (
    <div className="space-y-3 border-t border-slate-200 p-3">
      <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-600 text-xs font-bold text-white">
          {initials(user.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
          <p className="truncate text-xs text-slate-500">{user.email}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={onSignOut}
        disabled={isSigningOut}
        className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-danger-50 hover:text-danger-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 disabled:cursor-not-allowed disabled:opacity-55"
      >
        <LogOut className="size-4.5 shrink-0" aria-hidden="true" />
        {isSigningOut ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  )
}

function AdminBrand() {
  return (
    <Link
      to="/admin/dashboard"
      aria-label="Veyra admin dashboard"
      className="flex min-h-11 items-center gap-2.5 rounded-xl px-1 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
    >
      <span className="flex size-9 items-center justify-center rounded-xl bg-accent-600 text-white shadow-sm">
        <span aria-hidden="true" className="size-2.5 rounded-full bg-clay-100" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-lg font-bold tracking-tight">Veyra</span>
        <span className="mt-1 text-[0.62rem] font-bold tracking-[0.18em] text-slate-500 uppercase">
          Admin
        </span>
      </span>
    </Link>
  )
}

export function AdminLayout() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const location = useLocation()
  const { data: user } = useCurrentUser()
  const logout = useLogout()
  const { notify } = useToast()

  useEffect(() => {
    scrollToTop()
  }, [location.pathname])

  const handleSignOut = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        setMobileNavOpen(false)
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

  const closeMobileNav = () => setMobileNavOpen(false)

  return (
    <div className="min-h-dvh bg-[#F4F5F7] font-sans text-ink">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <RouteFocus />

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-slate-200 px-5">
          <AdminBrand />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <p className="px-3.5 pb-2 text-[0.65rem] font-bold tracking-[0.16em] text-slate-400 uppercase">
            Workspace
          </p>
          <AdminNavLinks />
        </div>
        <AdminAccount onSignOut={handleSignOut} isSigningOut={logout.isPending} />
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              aria-label="Open admin navigation"
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 lg:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">
                {currentSectionLabel(location.pathname)}
              </p>
              <p className="hidden text-xs text-slate-500 sm:block">
                {user ? `Signed in as ${user.name}` : 'Store operations'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">View storefront</span>
              <span className="sr-only sm:hidden">View storefront</span>
            </Link>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[90rem] px-4 py-6 focus:outline-none sm:px-6 sm:py-8 lg:px-8"
        >
          <Outlet />
        </main>
      </div>

      <Modal
        open={mobileNavOpen}
        onClose={closeMobileNav}
        title="Admin navigation"
        description="Manage the catalog, orders, and customers."
        side="right"
        closeLabel="Close admin navigation"
      >
        <div className="flex h-full min-h-[60vh] flex-col">
          <div className="flex-1">
            <AdminNavLinks onNavigate={closeMobileNav} />
          </div>
          <AdminAccount onSignOut={handleSignOut} isSigningOut={logout.isPending} />
        </div>
      </Modal>
    </div>
  )
}
