import { Banknote, PackageCheck, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'

const HIGHLIGHTS = [
  {
    Icon: Banknote,
    title: 'Cash on delivery',
    copy: 'Pay when your order arrives at your door.',
  },
  {
    Icon: PackageCheck,
    title: 'Free shipping over $100',
    copy: 'Every order is packed with care and tracked to you.',
  },
  {
    Icon: ShieldCheck,
    title: 'Your account, your orders',
    copy: 'Save your bag, check out faster, and follow every order.',
  },
] as const

export function AuthLayout({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: {
  eyebrow: string
  title: string
  subtitle: string
  children: ReactNode
  footer: ReactNode
}) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-8 lg:py-20">
      <aside className="relative hidden overflow-hidden rounded-3xl bg-ink p-10 text-canvas lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-clay-600/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-20 size-80 rounded-full bg-accent-600/35 blur-3xl"
        />

        <div className="relative">
          <LinkMark />
          <p className="mt-16 max-w-sm font-display text-4xl leading-[1.1] font-medium tracking-tight text-balance">
            Considered objects for everyday living.
          </p>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-canvas/70">
            A small, thoughtful collection for slower mornings, focused work, and a home that feels
            like yours.
          </p>
        </div>

        <ul className="relative mt-12 space-y-4">
          {HIGHLIGHTS.map(({ Icon, title, copy }) => (
            <li key={title} className="flex gap-3.5">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-canvas/10 text-canvas">
                <Icon className="size-4.5" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-canvas">{title}</span>
                <span className="mt-0.5 block text-sm leading-relaxed text-canvas/65">{copy}</span>
              </span>
            </li>
          ))}
        </ul>
      </aside>

      <section className="flex flex-col justify-center">
        <div className="mx-auto w-full max-w-md">
          <p className="text-xs font-bold tracking-[0.2em] text-accent-700 uppercase">{eyebrow}</p>
          <h1 className="mt-3 font-display text-4xl leading-[1.08] font-medium tracking-tight text-ink sm:text-5xl">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">{subtitle}</p>

          <div className="mt-8 rounded-3xl border border-line bg-surface p-6 shadow-[0_24px_60px_-42px_rgba(23,22,20,0.4)] sm:p-8">
            {children}
          </div>

          <div className="mt-6 text-center text-sm text-muted">{footer}</div>
        </div>
      </section>
    </div>
  )
}

function LinkMark() {
  return (
    <span className="inline-flex items-center gap-2 font-display text-2xl font-semibold tracking-tight">
      <span className="flex size-8 items-center justify-center rounded-full border border-canvas/25">
        <span className="size-2 rounded-full bg-clay-600" />
      </span>
      Veyra
    </span>
  )
}
