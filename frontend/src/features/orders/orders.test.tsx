import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { PaginatedResponse, OrderSummary } from '../../lib/types'
import {
  cloneFixture,
  deliveredOrderFixture,
  pendingOrderFixture,
  processingOrderFixture,
  toOrderSummary,
} from '../../test/fixtures'
import { getMain } from '../../test/helpers'
import { renderApp } from '../../test/render'
import { mockState, server, setMockOrders, signInAs } from '../../test/server'

const PENDING_NUMBER = 'VY-01J9DEMOORDER0000000001'
const PROCESSING_NUMBER = 'VY-01J9DEMOORDER0000000002'
const DELIVERED_NUMBER = 'VY-01J9DEMOORDER0000000003'

function header(): HTMLElement {
  return screen.getByRole('banner')
}

describe('OrderHistoryPage', () => {
  it('lists orders newest first with their status, payment state, totals, and detail links', async () => {
    signInAs()
    renderApp('/account/orders')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Your orders' }),
    ).toBeInTheDocument()
    expect(document.title).toBe('Your orders — Veyra')
    expect(await screen.findByText('3 orders')).toBeInTheDocument()

    const articles = within(getMain()).getAllByRole('article')
    expect(articles).toHaveLength(3)

    const expected = [
      {
        number: PENDING_NUMBER,
        id: 101,
        status: 'Pending',
        payment: 'Payment pending',
        placed: 'Placed May 10, 2026 · 2:30 PM UTC',
        pieces: '3 items · Cash on delivery',
        total: '$213',
      },
      {
        number: PROCESSING_NUMBER,
        id: 102,
        status: 'Processing',
        payment: 'Payment pending',
        placed: 'Placed May 2, 2026 · 9:15 AM UTC',
        pieces: '2 items · Cash on delivery',
        total: '$137',
      },
      {
        number: DELIVERED_NUMBER,
        id: 103,
        status: 'Delivered',
        payment: 'Paid',
        placed: 'Placed Apr 18, 2026 · 4:45 PM UTC',
        pieces: '2 items · Cash on delivery',
        total: '$64',
      },
    ]

    expected.forEach((entry, index) => {
      const article = articles[index]
      if (!article) {
        throw new Error(`Missing article at index ${index}`)
      }

      expect(
        within(article).getByRole('heading', { level: 2, name: entry.number }),
      ).toBeInTheDocument()
      expect(within(article).getByText(entry.status)).toBeInTheDocument()
      expect(within(article).getByText(entry.payment)).toBeInTheDocument()
      expect(within(article).getByText(entry.placed)).toBeInTheDocument()
      expect(within(article).getByText(entry.pieces)).toBeInTheDocument()
      expect(within(article).getByText(entry.total)).toBeInTheDocument()
      expect(within(article).getByRole('link', { name: entry.number })).toHaveAttribute(
        'href',
        `/account/orders/${entry.id}`,
      )
      expect(within(article).getByRole('link', { name: 'View order' })).toHaveAttribute(
        'href',
        `/account/orders/${entry.id}`,
      )
    })
  })

  it('labels a cancelled order as no payment due instead of payment pending', async () => {
    const cancelled = cloneFixture(pendingOrderFixture)
    cancelled.status = 'cancelled'
    cancelled.status_history = [
      ...cancelled.status_history,
      {
        id: 9,
        from_status: 'pending',
        to_status: 'cancelled',
        note: 'Cancelled by customer',
        changed_by: { id: 2, name: 'Maya Collins' },
        created_at: '2026-05-10T15:00:00.000Z',
      },
    ]
    setMockOrders([cancelled])
    signInAs()
    renderApp('/account/orders')

    expect(await screen.findByText('1 order')).toBeInTheDocument()

    const article = within(getMain()).getByRole('article')
    expect(within(article).getByText('Cancelled')).toBeInTheDocument()
    expect(within(article).getByText('No payment due')).toBeInTheDocument()
    expect(within(article).queryByText('Payment pending')).toBeNull()
  })

  it('paginates with the page in the URL and returns to page one without a query string', async () => {
    const user = userEvent.setup()
    const pageOrders = Array.from({ length: 12 }, (_, index) => ({
      ...cloneFixture(pendingOrderFixture),
      id: 201 + index,
      order_number: `VY-PAGE-${String(index + 1).padStart(2, '0')}`,
      placed_at: `2026-05-${String(20 - index).padStart(2, '0')}T10:00:00.000Z`,
    }))
    setMockOrders(pageOrders)
    signInAs()
    const { router } = renderApp('/account/orders')

    expect(await screen.findByText('12 orders')).toBeInTheDocument()
    await waitFor(() => {
      expect(within(getMain()).getAllByRole('article')).toHaveLength(10)
    })

    const firstPageNumbers = within(getMain())
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent)
    expect(firstPageNumbers).toEqual([
      'VY-PAGE-01',
      'VY-PAGE-02',
      'VY-PAGE-03',
      'VY-PAGE-04',
      'VY-PAGE-05',
      'VY-PAGE-06',
      'VY-PAGE-07',
      'VY-PAGE-08',
      'VY-PAGE-09',
      'VY-PAGE-10',
    ])

    const pagination = screen.getByRole('navigation', { name: 'Order history pages' })
    await user.click(within(pagination).getByRole('button', { name: 'Next page' }))

    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=2')
    })
    await waitFor(() => {
      expect(within(getMain()).getAllByRole('article')).toHaveLength(2)
    })
    expect(
      within(getMain())
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(['VY-PAGE-11', 'VY-PAGE-12'])

    await user.click(
      within(screen.getByRole('navigation', { name: 'Order history pages' })).getByRole('button', {
        name: 'Page 1',
      }),
    )

    await waitFor(() => {
      expect(router.state.location.search).toBe('')
    })
    await waitFor(() => {
      expect(within(getMain()).getAllByRole('article')).toHaveLength(10)
    })
    expect(router.state.location.pathname).toBe('/account/orders')
    expect(router.state.location.search).toBe('')
  })

  it('shows an empty state when the customer has no orders yet', async () => {
    signInAs()
    setMockOrders([])
    renderApp('/account/orders')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Your orders' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { level: 2, name: 'No orders yet' }),
    ).toBeInTheDocument()
    expect(within(getMain()).getByRole('link', { name: 'Start shopping' })).toHaveAttribute(
      'href',
      '/products',
    )
    expect(within(header()).getByRole('link', { name: 'Shopping bag, empty' })).toBeInTheDocument()
  })

  it('offers a way back when the requested page is past the end of the history', async () => {
    const user = userEvent.setup()
    signInAs()
    const { router } = renderApp('/account/orders?page=5')

    expect(
      await screen.findByRole('heading', { level: 2, name: 'No orders on this page' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back to your orders' }))

    expect(await screen.findByText('3 orders')).toBeInTheDocument()
    await waitFor(() => {
      expect(router.state.location.search).toBe('')
    })
    expect(within(getMain()).getAllByRole('article')).toHaveLength(3)
  })

  it('recovers from a failed history load when the customer retries', async () => {
    const user = userEvent.setup()
    signInAs()

    const summary = toOrderSummary(pendingOrderFixture)
    const oneOrder: PaginatedResponse<OrderSummary> = {
      data: [summary],
      links: { first: null, last: null, prev: null, next: null },
      meta: {
        current_page: 1,
        from: 1,
        last_page: 1,
        per_page: 10,
        to: 1,
        total: 1,
      },
    }

    let attempts = 0
    server.use(
      http.get('/api/v1/orders', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'Orders are unavailable right now.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json(oneOrder)
      }),
    )

    renderApp('/account/orders')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load your orders')
    expect(alert).toHaveTextContent('Orders are unavailable right now.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('1 order')).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { level: 2, name: PENDING_NUMBER }),
    ).toBeInTheDocument()
    expect(attempts).toBe(2)
  })
})

describe('OrderDetailPage', () => {
  it('renders a pending order with items, summary, delivery address, note, timeline, and cancel action', async () => {
    signInAs()
    renderApp('/account/orders/101')

    expect(
      await screen.findByRole('heading', { level: 1, name: PENDING_NUMBER }),
    ).toBeInTheDocument()
    expect(document.title).toBe(`Order ${PENDING_NUMBER} — Veyra`)

    const main = getMain()
    expect(within(main).getByRole('link', { name: 'Back to your orders' })).toHaveAttribute(
      'href',
      '/account/orders',
    )
    expect(within(main).getAllByText('Pending')).toHaveLength(2)
    expect(within(main).getByText('Payment pending')).toBeInTheDocument()
    expect(within(main).getByText('Placed May 10, 2026 · 2:30 PM UTC')).toBeInTheDocument()
    expect(screen.queryByText('Thank you — your order is confirmed')).toBeNull()

    const items = screen.getByRole('region', { name: 'Items' })
    expect(within(items).getByText('3 items')).toBeInTheDocument()
    expect(
      within(items).getByRole('heading', { level: 3, name: 'Aria Desk Lamp' }),
    ).toBeInTheDocument()
    expect(within(items).getByText('SKU VY-LGT-001')).toBeInTheDocument()
    expect(within(items).getByText('Qty 1 · $129 each')).toBeInTheDocument()
    expect(within(items).getByText('$129')).toBeInTheDocument()
    expect(
      within(items).getByRole('heading', { level: 3, name: 'Canvas Market Tote' }),
    ).toBeInTheDocument()
    expect(within(items).getByText('SKU VY-ACC-001')).toBeInTheDocument()
    expect(within(items).getByText('Qty 2 · $42 each')).toBeInTheDocument()
    expect(within(items).getByText('$84')).toBeInTheDocument()

    const summary = screen.getByRole('region', { name: 'Summary' })
    expect(within(summary).getAllByText('$213')).toHaveLength(2)
    expect(within(summary).getByText('Free')).toBeInTheDocument()
    expect(within(summary).getByText('Cash on delivery')).toBeInTheDocument()
    expect(within(summary).getByText('Pay in cash when your order arrives.')).toBeInTheDocument()
    expect(within(summary).getByRole('button', { name: 'Cancel order' })).toBeEnabled()
    expect(
      within(summary).getByText('Orders can only be cancelled while they are still pending.'),
    ).toBeInTheDocument()

    const address = screen.getByRole('region', { name: 'Delivery address' })
    expect(within(address).getByText('Maya Collins')).toBeInTheDocument()
    expect(within(address).getByText('+1 555 014 2020')).toBeInTheDocument()
    expect(within(address).getByText('24 Mercer Street')).toBeInTheDocument()
    expect(within(address).getByText('Apt 4B')).toBeInTheDocument()
    expect(within(address).getByText('Portland, Oregon 97204')).toBeInTheDocument()
    expect(within(address).getByText('US')).toBeInTheDocument()

    const note = screen.getByRole('region', { name: 'Your note' })
    expect(within(note).getByText('Leave with the front desk if I am out.')).toBeInTheDocument()

    const journey = screen.getByRole('region', { name: 'Order journey' })
    const history = within(journey).getAllByRole('listitem')
    expect(history).toHaveLength(1)
    expect(history[0]).toHaveTextContent('Pending')
    expect(history[0]).toHaveTextContent('Order placed')
    expect(history[0]).toHaveTextContent('Updated by Maya Collins')
  })

  it('sorts an out-of-order timeline chronologically and hides the cancel action for non-pending orders', async () => {
    const processing = cloneFixture(processingOrderFixture)
    processing.status_history.reverse()
    signInAs()
    setMockOrders([processing])
    renderApp('/account/orders/102')

    expect(
      await screen.findByRole('heading', { level: 1, name: PROCESSING_NUMBER }),
    ).toBeInTheDocument()

    const main = getMain()
    expect(within(main).getAllByText('Processing')).toHaveLength(2)
    expect(within(main).getByText('Payment pending')).toBeInTheDocument()
    expect(within(main).queryByRole('button', { name: 'Cancel order' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Your note' })).toBeNull()

    const journey = screen.getByRole('region', { name: 'Order journey' })
    const history = within(journey).getAllByRole('listitem')
    expect(history).toHaveLength(2)
    expect(history[0]).toHaveTextContent('Pending')
    expect(history[0]).toHaveTextContent('Order placed')
    expect(history[0]).toHaveTextContent('Updated by Maya Collins')
    expect(history[1]).toHaveTextContent('Processing')
    expect(history[1]).toHaveTextContent('Order accepted for fulfillment')
    expect(history[1]).toHaveTextContent('Updated by Veyra Admin')

    const address = screen.getByRole('region', { name: 'Delivery address' })
    expect(within(address).queryByText('Apt 4B')).toBeNull()
    expect(within(address).getByText('Portland, Oregon 97204')).toBeInTheDocument()
  })

  it('shows paid cash-on-delivery copy and the full journey for a delivered order', async () => {
    signInAs()
    setMockOrders([cloneFixture(deliveredOrderFixture)])
    renderApp('/account/orders/103')

    expect(
      await screen.findByRole('heading', { level: 1, name: DELIVERED_NUMBER }),
    ).toBeInTheDocument()

    const main = getMain()
    expect(within(main).getAllByText('Delivered')).toHaveLength(2)
    expect(within(main).getByText('Paid')).toBeInTheDocument()
    expect(within(main).queryByRole('button', { name: 'Cancel order' })).toBeNull()

    const items = screen.getByRole('region', { name: 'Items' })
    expect(within(items).getByText('2 items')).toBeInTheDocument()
    expect(
      within(items).getByRole('heading', { level: 3, name: 'Terra Stoneware Mug' }),
    ).toBeInTheDocument()
    expect(within(items).getByText('Qty 2 · $28 each')).toBeInTheDocument()
    expect(within(items).getByText('$56')).toBeInTheDocument()

    const summary = screen.getByRole('region', { name: 'Summary' })
    expect(within(summary).getByText('$64')).toBeInTheDocument()
    expect(within(summary).getByText('$56')).toBeInTheDocument()
    expect(within(summary).getByText('$8')).toBeInTheDocument()
    expect(within(summary).getByText('This order has been paid in full.')).toBeInTheDocument()

    const journey = screen.getByRole('region', { name: 'Order journey' })
    const history = within(journey).getAllByRole('listitem')
    expect(history).toHaveLength(4)
    expect(history[0]).toHaveTextContent('Pending')
    expect(history[1]).toHaveTextContent('Processing')
    expect(history[2]).toHaveTextContent('Shipped')
    expect(history[3]).toHaveTextContent('Delivered')
    expect(history[3]).toHaveTextContent('Order delivered and payment collected')
  })

  it('dismisses the cancel dialog without changing the order', async () => {
    const user = userEvent.setup()
    signInAs()
    renderApp('/account/orders/101')

    await screen.findByRole('heading', { level: 1, name: PENDING_NUMBER })

    await user.click(screen.getByRole('button', { name: 'Cancel order' }))

    const dialog = screen.getByRole('dialog', { name: 'Cancel this order?' })
    expect(dialog).toHaveAccessibleDescription(
      'This releases the reserved pieces and cannot be undone.',
    )
    expect(within(dialog).getByRole('button', { name: 'Keep order' })).toHaveFocus()
    expect(within(dialog).getByLabelText('Reason for cancelling (optional)')).toHaveValue('')
    expect(within(dialog).getByText('0/500 characters')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Keep order' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Cancel this order?' })).toBeNull()
    })
    expect(within(getMain()).getAllByText('Pending')).toHaveLength(2)
    const pendingOrder = mockState.orders.find((order) => order.id === 101)
    expect(pendingOrder?.status).toBe('pending')
    expect(within(getMain()).getByRole('button', { name: 'Cancel order' })).toBeEnabled()
  })

  it('cancels a pending order with a note, closes the dialog, and announces the result', async () => {
    const user = userEvent.setup()
    signInAs()
    renderApp('/account/orders/101')

    await screen.findByRole('heading', { level: 1, name: PENDING_NUMBER })

    await user.click(screen.getByRole('button', { name: 'Cancel order' }))

    const dialog = screen.getByRole('dialog', { name: 'Cancel this order?' })
    const note = 'Found a better fit for my desk.'
    const noteField = within(dialog).getByLabelText('Reason for cancelling (optional)')
    await user.type(noteField, note)

    expect(within(dialog).getByText(`${note.length}/500 characters`)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel order' }))

    expect(
      await screen.findByText(`Order ${PENDING_NUMBER} has been cancelled. No payment is due.`),
    ).toBeInTheDocument()
    expect(await screen.findByText('Order cancelled')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Cancel this order?' })).toBeNull()
    })

    const main = getMain()
    expect(
      within(main).getByRole('heading', { level: 1, name: PENDING_NUMBER }),
    ).toBeInTheDocument()
    expect(within(main).getAllByText('Cancelled')).toHaveLength(2)
    expect(within(main).getByText('No payment due')).toBeInTheDocument()
    expect(within(main).queryByText('Payment pending')).toBeNull()
    expect(within(main).queryByRole('button', { name: 'Cancel order' })).toBeNull()

    const summary = screen.getByRole('region', { name: 'Summary' })
    expect(
      within(summary).getByText('This order was cancelled — no payment is due.'),
    ).toBeInTheDocument()
    expect(within(summary).queryByText('Pay in cash when your order arrives.')).toBeNull()

    const journey = screen.getByRole('region', { name: 'Order journey' })
    const history = within(journey).getAllByRole('listitem')
    expect(history).toHaveLength(2)
    expect(history[1]).toHaveTextContent('Cancelled')
    expect(history[1]).toHaveTextContent(note)
    expect(history[1]).toHaveTextContent('Updated by Maya Collins')

    const cancelledOrder = mockState.orders.find((order) => order.id === 101)
    expect(cancelledOrder?.status).toBe('cancelled')
    expect(cancelledOrder?.status_history).toHaveLength(2)
    expect(cancelledOrder?.status_history[1]).toMatchObject({
      from_status: 'pending',
      to_status: 'cancelled',
      note,
      changed_by: { id: 2, name: 'Maya Collins' },
    })
  })

  it('keeps the dialog open with an error when the order can no longer be cancelled', async () => {
    const user = userEvent.setup()
    signInAs()

    let cancelAttempts = 0
    server.use(
      http.post('/api/v1/orders/:order/cancel', () => {
        cancelAttempts += 1
        return HttpResponse.json(
          { message: 'Only pending orders can be cancelled.', code: 'invalid_order_transition' },
          { status: 409 },
        )
      }),
    )

    renderApp('/account/orders/101')
    await screen.findByRole('heading', { level: 1, name: PENDING_NUMBER })

    await user.click(screen.getByRole('button', { name: 'Cancel order' }))

    const dialog = screen.getByRole('dialog', { name: 'Cancel this order?' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel order' }))

    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent('Only pending orders can be cancelled.')
    expect(cancelAttempts).toBe(1)
    expect(screen.getByRole('dialog', { name: 'Cancel this order?' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Cancel order' })).toBeEnabled()
    expect(screen.queryByText('Order cancelled')).toBeNull()

    await user.click(within(dialog).getByRole('button', { name: 'Keep order' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Cancel this order?' })).toBeNull()
    })
    expect(within(getMain()).getAllByText('Pending')).toHaveLength(2)

    await user.click(within(getMain()).getByRole('button', { name: 'Cancel order' }))
    const reopened = screen.getByRole('dialog', { name: 'Cancel this order?' })
    expect(within(reopened).queryByRole('alert')).toBeNull()
    expect(cancelAttempts).toBe(1)
  })

  it('shows a not-found state for an unknown order', async () => {
    signInAs()
    renderApp('/account/orders/9999')

    expect(
      await screen.findByRole('heading', { level: 2, name: 'We could not find that order' }),
    ).toBeInTheDocument()
    expect(within(getMain()).getByRole('link', { name: 'Back to your orders' })).toHaveAttribute(
      'href',
      '/account/orders',
    )
  })

  it("explains when the customer tries to view someone else's order", async () => {
    signInAs()
    setMockOrders([
      {
        ...cloneFixture(pendingOrderFixture),
        id: 201,
        order_number: 'VY-SOMEONE-ELSE-0001',
        customer: { id: 99, name: 'Jordan Vale', email: 'jordan@veyra.test' },
      },
    ])
    renderApp('/account/orders/201')

    expect(
      await screen.findByRole('heading', { level: 2, name: 'This order is not yours to view' }),
    ).toBeInTheDocument()
    expect(within(getMain()).getByRole('link', { name: 'View your orders' })).toHaveAttribute(
      'href',
      '/account/orders',
    )
    expect(screen.queryByText('VY-SOMEONE-ELSE-0001')).toBeNull()
  })

  it('recovers from a failed order load when the customer retries', async () => {
    const user = userEvent.setup()
    signInAs()

    let attempts = 0
    server.use(
      http.get('/api/v1/orders/:order', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'That order could not be opened right now.', code: 'server_error' },
            { status: 500 },
          )
        }

        return HttpResponse.json({ data: cloneFixture(pendingOrderFixture) })
      }),
    )

    renderApp('/account/orders/101')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load this order')
    expect(alert).toHaveTextContent('That order could not be opened right now.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: PENDING_NUMBER }),
    ).toBeInTheDocument()
    expect(attempts).toBe(2)
  })
})
