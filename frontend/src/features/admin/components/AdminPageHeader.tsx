import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

interface AdminPageHeaderProps {
  title: string
  description?: ReactNode
  eyebrow?: string
  actions?: ReactNode
  backTo?: string
  backLabel?: string
}

export function AdminPageHeader({
  title,
  description,
  eyebrow = 'Admin',
  actions,
  backTo,
  backLabel = 'Back',
}: AdminPageHeaderProps) {
  return (
    <div>
      {backTo ? (
        <Link
          to={backTo}
          className="mb-4 inline-flex min-h-9 items-center gap-1.5 rounded-full text-sm font-semibold text-slate-600 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {backLabel}
        </Link>
      ) : null}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[0.68rem] font-bold tracking-[0.18em] text-accent-700 uppercase">
            {eyebrow}
          </p>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
          {description ? (
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </div>
  )
}
