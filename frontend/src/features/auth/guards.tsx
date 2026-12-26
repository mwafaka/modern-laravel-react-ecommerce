import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router'
import { Spinner } from '../../components/ui/Spinner'
import { ForbiddenPage } from '../../pages/ForbiddenPage'
import { safeRedirect } from '../../lib/utils'
import { useCurrentUser } from './hooks'

function SessionLoading({ label }: { label: string }) {
  return (
    <div className="flex min-h-[55vh] items-center justify-center px-4" role="status">
      <Spinner className="size-6 text-accent-600" label={label} />
    </div>
  )
}

export function ProtectedRoute() {
  const location = useLocation()
  const { data: user, isPending } = useCurrentUser()

  if (isPending) {
    return <SessionLoading label="Checking your session…" />
  }

  if (!user) {
    const target = `${location.pathname}${location.search}`
    return <Navigate to={`/login?redirect=${encodeURIComponent(target)}`} replace />
  }

  return <Outlet />
}

export function AdminRoute() {
  const location = useLocation()
  const { data: user, isPending } = useCurrentUser()

  if (isPending) {
    return <SessionLoading label="Checking your access…" />
  }

  if (!user) {
    const target = `${location.pathname}${location.search}`
    return <Navigate to={`/login?redirect=${encodeURIComponent(target)}`} replace />
  }

  if (user.role !== 'admin') {
    return <ForbiddenPage />
  }

  return <Outlet />
}

export function GuestRoute() {
  const [searchParams] = useSearchParams()
  const { data: user, isPending } = useCurrentUser()

  if (isPending) {
    return <SessionLoading label="Checking your session…" />
  }

  if (user) {
    return <Navigate to={safeRedirect(searchParams.get('redirect'))} replace />
  }

  return <Outlet />
}
