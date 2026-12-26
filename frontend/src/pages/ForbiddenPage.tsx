import { ArrowRight, Home, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router'
import { buttonClasses } from '../components/ui/buttonClasses'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

export function ForbiddenPage() {
  useDocumentTitle('Access restricted')

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col items-center justify-center bg-[#F4F5F7] px-4 py-20 text-center sm:px-6">
      <p className="text-8xl leading-none font-bold tracking-[-0.05em] text-slate-200 select-none sm:text-9xl">
        403
      </p>
      <span className="mt-6 flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-800 ring-1 ring-amber-700/15">
        <ShieldAlert className="size-7" aria-hidden="true" />
      </span>
      <p className="mt-5 text-xs font-bold tracking-[0.18em] text-amber-800 uppercase">
        Access restricted
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink text-balance sm:text-4xl">
        This area is for Veyra administrators
      </h1>
      <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-600 sm:text-base">
        Your account does not have permission to open the admin console. Head back to the storefront
        to keep shopping, or review your own orders from your account.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link to="/" className={buttonClasses({ size: 'lg' })}>
          <Home className="size-4.5" aria-hidden="true" />
          Back to storefront
        </Link>
        <Link to="/account/orders" className={buttonClasses({ variant: 'outline', size: 'lg' })}>
          View your orders
          <ArrowRight className="size-4.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}
