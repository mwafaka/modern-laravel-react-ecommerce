export const labelClasses = 'block text-[0.8rem] font-semibold tracking-[0.005em] text-ink-soft'

export const fieldBaseClasses =
  'block w-full rounded-2xl border border-line bg-surface px-4 text-sm text-ink shadow-[inset_0_1px_2px_rgba(27,25,22,0.03)] transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted/65 hover:border-line-strong focus:border-accent-600 focus:outline-none focus:ring-4 focus:ring-accent-600/10 disabled:cursor-not-allowed disabled:bg-sand/50 disabled:text-muted aria-[invalid=true]:border-danger-600 aria-[invalid=true]:focus:ring-danger-600/12'

export const errorClasses = 'text-xs leading-relaxed font-medium text-danger-700'

export function describedBy(...ids: Array<string | false | null | undefined>): string | undefined {
  const joined = ids.filter(Boolean).join(' ')
  return joined === '' ? undefined : joined
}
