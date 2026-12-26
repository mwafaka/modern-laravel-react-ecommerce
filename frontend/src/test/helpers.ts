import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

export function getMain(): HTMLElement {
  return screen.getByRole('main')
}

function labelPattern(label: string): RegExp {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${escaped}\\*?$`)
}

/**
 * Required fields render a decorative asterisk inside their <label>, so match
 * the label text with or without that marker.
 */
export function fieldByLabel(label: string): HTMLInputElement {
  return screen.getByLabelText<HTMLInputElement>(labelPattern(label))
}

export async function typeInto(user: UserEvent, label: string, value: string): Promise<void> {
  const field = fieldByLabel(label)
  await user.clear(field)
  if (value !== '') {
    await user.type(field, value)
  }
}

export interface CheckoutOverrides {
  name?: string
  phone?: string
  address?: string
  city?: string
  state?: string
  postal?: string
  country?: string
  note?: string
}

export async function fillCheckoutForm(
  user: UserEvent,
  overrides: CheckoutOverrides = {},
): Promise<void> {
  const values = {
    name: overrides.name ?? 'Maya Collins',
    phone: overrides.phone ?? '+1 555 014 2020',
    address: overrides.address ?? '24 Mercer Street',
    city: overrides.city ?? 'Portland',
    state: overrides.state ?? 'Oregon',
    postal: overrides.postal ?? '97204',
    country: overrides.country ?? 'US',
  }

  await typeInto(user, 'Full name', values.name)
  await typeInto(user, 'Phone number', values.phone)
  await typeInto(user, 'Street address', values.address)
  await typeInto(user, 'City', values.city)
  await typeInto(user, 'State or region', values.state)
  await typeInto(user, 'Postal code', values.postal)
  await typeInto(user, 'Country code', values.country)

  if (overrides.note !== undefined) {
    await typeInto(user, 'Note for your order (optional)', overrides.note)
  }
}

export function cartLineFor(productName: string): HTMLElement {
  const link = screen.getByRole('link', { name: productName })
  const line = link.closest('li')

  if (!(line instanceof HTMLElement)) {
    throw new Error(`Could not find a cart line for ${productName}`)
  }

  return line
}

export function quantityInput(label: string): HTMLInputElement {
  return screen.getByLabelText<HTMLInputElement>(label)
}

export function quantityButtons(label: string): {
  line: HTMLElement
  increase: HTMLElement
  decrease: HTMLElement
  input: HTMLInputElement
} {
  const input = quantityInput(label)
  const line = input.parentElement

  if (!(line instanceof HTMLElement)) {
    throw new Error(`Could not find quantity controls for ${label}`)
  }

  return {
    line,
    input,
    increase: within(line).getByRole('button', { name: 'Increase quantity' }),
    decrease: within(line).getByRole('button', { name: 'Decrease quantity' }),
  }
}
