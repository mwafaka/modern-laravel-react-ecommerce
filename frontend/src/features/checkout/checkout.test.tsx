import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { ariaDeskLamp, buildCart, buildDemoCart, wovenFloorCushion } from '../../test/fixtures'
import { fieldByLabel, fillCheckoutForm, getMain, typeInto } from '../../test/helpers'
import { renderApp } from '../../test/render'
import { mockState, server, setMockCart, signInAs } from '../../test/server'

const ORDER_NUMBER = 'VY-01J9TEST0000000104'

function header(): HTMLElement {
  return screen.getByRole('banner')
}

function orderSummary(): HTMLElement {
  return screen.getByRole('complementary', { name: 'Order summary' })
}

async function openCheckoutWithDemoBag() {
  signInAs()
  setMockCart(buildDemoCart())
  const rendered = renderApp('/checkout')

  await screen.findByRole('heading', { level: 1, name: 'Checkout' })
  return rendered
}

describe('CheckoutPage', () => {
  it('renders the prefilled shipping form and order summary', async () => {
    await openCheckoutWithDemoBag()

    expect(document.title).toBe('Checkout — Veyra')
    expect(fieldByLabel('Full name')).toHaveValue('Maya Collins')
    expect(
      screen.getByText(/Tell us where to send your order\. You will pay in cash when it arrives/),
    ).toBeInTheDocument()

    const summary = orderSummary()
    expect(
      within(summary).getByRole('heading', { level: 2, name: 'Your order' }),
    ).toBeInTheDocument()
    expect(within(summary).getByText('3 pieces in your bag')).toBeInTheDocument()
    expect(within(summary).getByRole('link', { name: 'Edit bag' })).toHaveAttribute('href', '/cart')
    expect(within(summary).getByText('Aria Desk Lamp')).toBeInTheDocument()
    expect(within(summary).getByText('Canvas Market Tote')).toBeInTheDocument()
    expect(within(summary).getByText('Qty 1 · $129 each')).toBeInTheDocument()
    expect(within(summary).getByText('Qty 2 · $42 each')).toBeInTheDocument()
    expect(within(summary).getAllByText('$213')).toHaveLength(2)
    expect(within(summary).getByText('Free')).toBeInTheDocument()

    expect(screen.getByRole('button', { name: 'Place order · $213' })).toBeEnabled()
    expect(screen.getByText('Cash on delivery')).toBeInTheDocument()
    expect(screen.getByLabelText('Note for your order (optional)')).toHaveValue('')
  })

  it('shows an empty state when there is nothing to check out', async () => {
    signInAs()
    renderApp('/checkout')

    expect(await screen.findByRole('heading', { level: 1, name: 'Checkout' })).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Checkout details' })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Your bag is empty' })).toBeInTheDocument()
    expect(within(getMain()).getByRole('link', { name: 'Explore the collection' })).toHaveAttribute(
      'href',
      '/products',
    )
  })

  it('asks the customer to fix unavailable pieces before checking out', async () => {
    signInAs()
    setMockCart(
      buildCart([
        { product: ariaDeskLamp, quantity: 1 },
        { product: wovenFloorCushion, quantity: 1 },
      ]),
    )
    renderApp('/checkout')

    expect(await screen.findByRole('heading', { level: 1, name: 'Checkout' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: 'Your bag needs a quick fix' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Checkout details' })).toBeNull()
    expect(within(getMain()).getByRole('link', { name: 'Review your bag' })).toHaveAttribute(
      'href',
      '/cart',
    )
  })

  it('validates required fields and formats on the client before sending a request', async () => {
    const user = userEvent.setup()
    let attempts = 0
    server.use(
      http.post('/api/v1/checkout', () => {
        attempts += 1
        return HttpResponse.json({ message: 'Should not be called.' }, { status: 500 })
      }),
    )

    await openCheckoutWithDemoBag()

    await typeInto(user, 'Full name', '   ')
    await typeInto(user, 'Phone number', 'call me maybe')
    await typeInto(user, 'Street address', '   ')
    await typeInto(user, 'City', '   ')
    await typeInto(user, 'State or region', '   ')
    await typeInto(user, 'Postal code', '   ')
    await typeInto(user, 'Country code', '12')

    await user.click(screen.getByRole('button', { name: 'Place order · $213' }))

    expect(await screen.findByText('Enter the recipient’s full name.')).toBeInTheDocument()
    expect(
      screen.getByText('Use only digits, spaces, and + - ( ) in the phone number.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Enter your street address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your city.')).toBeInTheDocument()
    expect(screen.getByText('Enter your state or region.')).toBeInTheDocument()
    expect(screen.getByText('Enter your postal code.')).toBeInTheDocument()
    expect(screen.getByText('Enter a two-letter country code, such as US.')).toBeInTheDocument()

    expect(fieldByLabel('Full name')).toHaveAttribute('aria-invalid', 'true')
    expect(fieldByLabel('Phone number')).toHaveAttribute('aria-invalid', 'true')
    expect(fieldByLabel('Phone number')).toHaveAccessibleDescription(
      'Use only digits, spaces, and + - ( ) in the phone number.',
    )
    expect(fieldByLabel('Full name')).toHaveFocus()
    expect(attempts).toBe(0)
    expect(screen.queryByText('We could not place your order')).toBeNull()
  })

  it('places an order, confirms it, and lands on the new order detail', async () => {
    const user = userEvent.setup()
    const { router } = await openCheckoutWithDemoBag()

    await fillCheckoutForm(user, { note: 'Please ring the bell twice.' })
    await user.click(screen.getByRole('button', { name: 'Place order · $213' }))

    const heading = await screen.findByRole('heading', { level: 1, name: ORDER_NUMBER })
    expect(heading).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/account/orders/104')
    expect(router.state.location.state).toEqual({ justPlaced: true })
    expect(document.title).toBe(`Order ${ORDER_NUMBER} — Veyra`)

    expect(
      await screen.findByText(`Thank you — order ${ORDER_NUMBER} is confirmed.`),
    ).toBeInTheDocument()
    expect(within(header()).getByRole('link', { name: 'Shopping bag, empty' })).toBeInTheDocument()

    const confirmation = screen
      .getByText('Thank you — your order is confirmed')
      .closest<HTMLElement>('[role="status"]')
    expect(confirmation).toHaveTextContent(`We have received order ${ORDER_NUMBER}.`)
    expect(confirmation).toHaveTextContent('$213 ready in cash when it arrives.')

    const main = getMain()
    expect(within(main).getByText('Order placed', { selector: 'p' })).toBeInTheDocument()
    expect(
      within(main).getByRole('heading', { level: 3, name: 'Aria Desk Lamp' }),
    ).toBeInTheDocument()
    expect(
      within(main).getByRole('heading', { level: 3, name: 'Canvas Market Tote' }),
    ).toBeInTheDocument()
    expect(within(main).getByText('Qty 1 · $129 each')).toBeInTheDocument()
    expect(within(main).getByText('Qty 2 · $42 each')).toBeInTheDocument()
    expect(screen.getByText('24 Mercer Street')).toBeInTheDocument()
    expect(screen.getByText('Portland, Oregon 97204')).toBeInTheDocument()
    expect(screen.getByText('Please ring the bell twice.')).toBeInTheDocument()

    const journey = screen.getByRole('region', { name: 'Order journey' })
    expect(within(journey).getByText('Updated by Maya Collins')).toBeInTheDocument()

    const summary = screen.getByRole('complementary', { name: 'Order summary and delivery' })
    expect(within(summary).getAllByText('$213')).toHaveLength(2)
    expect(within(summary).getByText('Free')).toBeInTheDocument()
    expect(within(summary).getByText('Pay in cash when your order arrives.')).toBeInTheDocument()

    const placedOrder = mockState.orders[0]
    expect(placedOrder).toMatchObject({
      id: 104,
      order_number: ORDER_NUMBER,
      status: 'pending',
      payment_status: 'pending',
      payment_method: 'cod',
      customer_note: 'Please ring the bell twice.',
      shipping: {
        name: 'Maya Collins',
        phone: '+1 555 014 2020',
        address_line1: '24 Mercer Street',
        address_line2: null,
        city: 'Portland',
        state: 'Oregon',
        postal_code: '97204',
        country: 'US',
      },
    })
    expect(mockState.cart.items).toHaveLength(0)
    expect(placedOrder?.status_history).toHaveLength(1)
  })

  it('maps server validation errors to their fields and stays on checkout', async () => {
    const user = userEvent.setup()
    const { router } = await openCheckoutWithDemoBag()

    server.use(
      http.post('/api/v1/checkout', () =>
        HttpResponse.json(
          {
            message: 'The given data was invalid.',
            code: 'validation_failed',
            errors: {
              shipping_phone: ['The shipping phone field format is invalid.'],
              shipping_postal_code: ['We do not deliver to that postal code yet.'],
              customer_note: ['The note field is too long.'],
            },
          },
          { status: 422 },
        ),
      ),
    )

    await fillCheckoutForm(user)
    await user.click(screen.getByRole('button', { name: 'Place order · $213' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not place your order')
    expect(alert).toHaveTextContent('The given data was invalid.')
    expect(within(alert).queryByRole('link', { name: 'Review bag' })).toBeNull()

    expect(screen.getByText('The shipping phone field format is invalid.')).toBeInTheDocument()
    expect(screen.getByText('We do not deliver to that postal code yet.')).toBeInTheDocument()
    expect(screen.getByText('The note field is too long.')).toBeInTheDocument()
    expect(fieldByLabel('Phone number')).toHaveAttribute('aria-invalid', 'true')
    expect(fieldByLabel('Postal code')).toHaveAttribute('aria-invalid', 'true')
    expect(fieldByLabel('Phone number')).toHaveFocus()
    expect(router.state.location.pathname).toBe('/checkout')
  })

  it('handles a stock conflict and links back to the bag for review', async () => {
    const user = userEvent.setup()
    const { router } = await openCheckoutWithDemoBag()

    server.use(
      http.post('/api/v1/checkout', () =>
        HttpResponse.json(
          {
            message: 'Some pieces in your bag are no longer available. Please review your bag.',
            code: 'insufficient_stock',
            errors: { items: ['Only 1 unit of "Aria Desk Lamp" is available.'] },
          },
          { status: 409 },
        ),
      ),
    )

    await fillCheckoutForm(user)
    await user.click(screen.getByRole('button', { name: 'Place order · $213' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not place your order')
    expect(alert).toHaveTextContent(
      'Some pieces in your bag are no longer available. Please review your bag.',
    )
    const reviewLink = within(alert).getByRole('link', { name: 'Review bag' })
    expect(reviewLink).toHaveAttribute('href', '/cart')
    expect(router.state.location.pathname).toBe('/checkout')

    await user.click(reviewLink)

    expect(await screen.findByRole('heading', { level: 1, name: 'Your bag' })).toBeInTheDocument()
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/cart')
    })
    expect(screen.queryByRole('heading', { level: 1, name: 'Checkout' })).toBeNull()
  })

  it('explains an empty-cart conflict returned by the server', async () => {
    const user = userEvent.setup()
    await openCheckoutWithDemoBag()

    server.use(
      http.post('/api/v1/checkout', () =>
        HttpResponse.json(
          { message: 'Your bag is empty. Add something before checking out.', code: 'cart_empty' },
          { status: 409 },
        ),
      ),
    )

    await fillCheckoutForm(user)
    await user.click(screen.getByRole('button', { name: 'Place order · $213' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not place your order')
    expect(alert).toHaveTextContent('Your bag is empty. Add something before checking out.')
    expect(within(alert).getByRole('link', { name: 'Review bag' })).toHaveAttribute('href', '/cart')
  })

  it('recovers when the bag fails to load for checkout', async () => {
    const user = userEvent.setup()
    signInAs()
    setMockCart(buildDemoCart())

    let attempts = 0
    server.use(
      http.get('/api/v1/cart', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'Checkout is temporarily unavailable.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json({ data: buildDemoCart() })
      }),
    )

    renderApp('/checkout')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load checkout')
    expect(alert).toHaveTextContent('Checkout is temporarily unavailable.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Checkout' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Place order · $213' })).toBeInTheDocument()
    expect(attempts).toBe(2)
  })
})
