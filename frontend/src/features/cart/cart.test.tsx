import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import {
  ariaDeskLamp,
  buildCart,
  buildDemoCart,
  canvasMarketTote,
  wovenFloorCushion,
} from '../../test/fixtures'
import { cartLineFor, getMain, quantityButtons } from '../../test/helpers'
import { renderApp } from '../../test/render'
import { server, setMockCart, signInAs } from '../../test/server'

function header(): HTMLElement {
  return screen.getByRole('banner')
}

function summary(): HTMLElement {
  return screen.getByRole('complementary', { name: 'Order summary' })
}

describe('CartPage', () => {
  it('renders bag lines, totals, and the complimentary shipping state', async () => {
    signInAs()
    setMockCart(buildDemoCart())
    renderApp('/cart')

    expect(await screen.findByRole('heading', { level: 1, name: 'Your bag' })).toBeInTheDocument()
    expect(document.title).toBe('Your bag — Veyra')
    expect(
      within(header()).getByRole('link', { name: 'Shopping bag, 3 items' }),
    ).toBeInTheDocument()

    const main = getMain()
    expect(within(main).getByText('3 items across 2 lines')).toBeInTheDocument()
    expect(within(main).getByRole('link', { name: 'Aria Desk Lamp' })).toHaveAttribute(
      'href',
      '/products/aria-desk-lamp',
    )
    expect(within(main).getByRole('link', { name: 'Canvas Market Tote' })).toHaveAttribute(
      'href',
      '/products/canvas-market-tote',
    )
    expect(quantityButtons('Quantity for Aria Desk Lamp').input).toHaveValue(1)
    expect(quantityButtons('Quantity for Canvas Market Tote').input).toHaveValue(2)

    const orderSummary = summary()
    expect(within(orderSummary).getAllByText('$213')).toHaveLength(2)
    expect(within(orderSummary).getByText('Free')).toBeInTheDocument()
    expect(
      within(orderSummary).getByText('You have unlocked complimentary shipping.'),
    ).toBeInTheDocument()
    expect(
      within(orderSummary).getByRole('progressbar', { name: 'Progress toward free shipping' }),
    ).toHaveAttribute('aria-valuenow', '10000')
    expect(
      within(orderSummary).getByRole('link', { name: 'Continue to checkout' }),
    ).toHaveAttribute('href', '/checkout')
  })

  it('shows shipping and a progress meter below the free-shipping threshold', async () => {
    signInAs()
    setMockCart(buildCart([{ product: canvasMarketTote, quantity: 1 }]))
    renderApp('/cart')

    expect(await screen.findByRole('heading', { level: 1, name: 'Your bag' })).toBeInTheDocument()
    expect(within(header()).getByRole('link', { name: 'Shopping bag, 1 item' })).toBeInTheDocument()
    expect(within(getMain()).getByText('1 item across 1 line')).toBeInTheDocument()

    const orderSummary = summary()
    expect(within(orderSummary).getByText('$42')).toBeInTheDocument()
    expect(within(orderSummary).getByText('$8')).toBeInTheDocument()
    expect(within(orderSummary).getByText('$50')).toBeInTheDocument()
    expect(
      within(orderSummary).getByText('Add $58 more for complimentary shipping.'),
    ).toBeInTheDocument()

    const meter = within(orderSummary).getByRole('progressbar', {
      name: 'Progress toward free shipping',
    })
    expect(meter).toHaveAttribute('aria-valuemin', '0')
    expect(meter).toHaveAttribute('aria-valuemax', '10000')
    expect(meter).toHaveAttribute('aria-valuenow', '4200')
  })

  it('updates quantities, line totals, the order summary, and the header badge', async () => {
    const user = userEvent.setup()
    signInAs()
    setMockCart(buildDemoCart())
    renderApp('/cart')

    await screen.findByRole('heading', { level: 1, name: 'Your bag' })

    await user.click(quantityButtons('Quantity for Aria Desk Lamp').increase)

    expect(
      await within(header()).findByRole('link', { name: 'Shopping bag, 4 items' }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(within(summary()).getAllByText('$342')).toHaveLength(2)
    })
    expect(within(cartLineFor('Aria Desk Lamp')).getByText('$258')).toBeInTheDocument()
    expect(quantityButtons('Quantity for Aria Desk Lamp').input).toHaveValue(2)

    await user.click(quantityButtons('Quantity for Canvas Market Tote').decrease)

    expect(
      await within(header()).findByRole('link', { name: 'Shopping bag, 3 items' }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(within(summary()).getAllByText('$300')).toHaveLength(2)
    })
    expect(within(cartLineFor('Canvas Market Tote')).getByText('$42')).toBeInTheDocument()
    expect(quantityButtons('Quantity for Canvas Market Tote').input).toHaveValue(1)
  })

  it('removes a line, announces it, and shows the empty state after the last piece', async () => {
    const user = userEvent.setup()
    signInAs()
    setMockCart(buildCart([{ product: canvasMarketTote, quantity: 1 }]))
    renderApp('/cart')

    await screen.findByRole('heading', { level: 1, name: 'Your bag' })

    await user.click(screen.getByRole('button', { name: 'Remove Canvas Market Tote from bag' }))

    expect(
      await screen.findByText('Canvas Market Tote was removed from your bag.'),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Your bag is empty' }),
    ).toBeInTheDocument()
    expect(within(getMain()).getByRole('link', { name: 'Explore the collection' })).toHaveAttribute(
      'href',
      '/products',
    )
    expect(within(header()).getByRole('link', { name: 'Shopping bag, empty' })).toBeInTheDocument()
  })

  it('blocks checkout while an unavailable piece remains and unblocks after removing it', async () => {
    const user = userEvent.setup()
    signInAs()
    setMockCart(
      buildCart([
        { product: ariaDeskLamp, quantity: 1 },
        { product: wovenFloorCushion, quantity: 1 },
      ]),
    )
    renderApp('/cart')

    await screen.findByRole('heading', { level: 1, name: 'Your bag' })

    const main = getMain()
    const alert = within(main).getByRole('alert')
    expect(alert).toHaveTextContent('Some pieces need attention')
    expect(alert).toHaveTextContent('Remove them from your bag before continuing to checkout.')

    const cushionLine = cartLineFor('Woven Floor Cushion')
    expect(within(cushionLine).getByText('Unavailable')).toBeInTheDocument()
    expect(within(cushionLine).getByText('Not included in total')).toBeInTheDocument()
    expect(
      within(cushionLine).getByText('"Woven Floor Cushion" is out of stock.'),
    ).toBeInTheDocument()
    expect(within(cushionLine).queryByRole('button', { name: 'Increase quantity' })).toBeNull()

    expect(within(main).getByRole('button', { name: 'Continue to checkout' })).toBeDisabled()
    expect(within(main).queryByRole('link', { name: 'Continue to checkout' })).toBeNull()
    expect(within(summary()).getAllByText('$129')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Remove Woven Floor Cushion from bag' }))

    expect(
      await within(header()).findByRole('link', { name: 'Shopping bag, 1 item' }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(within(main).queryByRole('alert')).toBeNull()
    })
    expect(screen.queryByText('Unavailable')).toBeNull()
    expect(within(main).getByRole('link', { name: 'Continue to checkout' })).toHaveAttribute(
      'href',
      '/checkout',
    )
  })

  it('reports stock conflicts on quantity changes without losing the saved bag line', async () => {
    const user = userEvent.setup()
    signInAs()
    setMockCart(buildDemoCart())

    let patchCalls = 0
    server.use(
      http.patch('/api/v1/cart/items/:cartItem', () => {
        patchCalls += 1
        return HttpResponse.json(
          {
            message: 'Only 1 unit of "Aria Desk Lamp" is available.',
            code: 'insufficient_stock',
            errors: { quantity: ['Only 1 unit of "Aria Desk Lamp" is available.'] },
          },
          { status: 409 },
        )
      }),
    )

    renderApp('/cart')
    await screen.findByRole('heading', { level: 1, name: 'Your bag' })

    await user.click(quantityButtons('Quantity for Aria Desk Lamp').increase)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Your bag was not updated')
    expect(alert).toHaveTextContent('Only 1 unit of "Aria Desk Lamp" is available.')
    expect(patchCalls).toBe(1)

    await waitFor(() => {
      expect(quantityButtons('Quantity for Aria Desk Lamp').input).toHaveValue(1)
    })
    expect(
      within(header()).getByRole('link', { name: 'Shopping bag, 3 items' }),
    ).toBeInTheDocument()

    await user.click(within(alert).getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows an empty bag state', async () => {
    signInAs()
    renderApp('/cart')

    expect(await screen.findByRole('heading', { level: 1, name: 'Your bag' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Your bag is empty' })).toBeInTheDocument()
    expect(within(getMain()).getByRole('link', { name: 'Explore the collection' })).toHaveAttribute(
      'href',
      '/products',
    )
    expect(within(header()).getByRole('link', { name: 'Shopping bag, empty' })).toBeInTheDocument()
  })

  it('recovers from a failed bag load when the customer retries', async () => {
    const user = userEvent.setup()
    signInAs()
    setMockCart(buildDemoCart())

    let attempts = 0
    server.use(
      http.get('/api/v1/cart', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'The bag service is taking a break.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json({ data: buildDemoCart() })
      }),
    )

    renderApp('/cart')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load your bag')
    expect(alert).toHaveTextContent('The bag service is taking a break.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('3 items across 2 lines')).toBeInTheDocument()
    expect(attempts).toBe(2)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
