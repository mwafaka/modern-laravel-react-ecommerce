import { ArrowRight, Home } from 'lucide-react'
import { Link } from 'react-router'
import { buttonClasses } from '../components/ui/buttonClasses'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

export function NotFoundPage() {
  useDocumentTitle('Page not found')

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center px-4 py-20 text-center sm:px-6 sm:py-28">
      <p className="font-display text-8xl leading-none font-medium tracking-[-0.05em] text-accent-600/20 select-none sm:text-9xl">
        404
      </p>
      <p className="mt-4 text-[0.7rem] font-bold tracking-[0.2em] text-clay-700 uppercase">
        Page not found
      </p>
      <h1 className="mt-3 font-display text-4xl leading-[1.05] font-medium tracking-tight text-ink text-balance sm:text-5xl">
        This page wandered off the shelf.
      </h1>
      <p className="mt-4 max-w-lg text-sm leading-relaxed text-muted sm:text-base">
        The link may be out of date, or the page may have moved. Head back to the storefront and
        find something worth keeping.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link to="/" className={buttonClasses({ size: 'lg' })}>
          <Home className="size-4.5" aria-hidden="true" />
          Back to home
        </Link>
        <Link to="/products" className={buttonClasses({ variant: 'outline', size: 'lg' })}>
          Browse the collection
          <ArrowRight className="size-4.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}
