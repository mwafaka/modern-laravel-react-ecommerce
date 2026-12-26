import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import {
  adminUser,
  cloneFixture,
  deliveredOrderFixture,
  pendingOrderFixture,
  processingOrderFixture,
  toOrderSummary,
} from '../../test/fixtures'
import { getMain, typeInto } from '../../test/helpers'
import { renderApp } from '../../test/render'
import { mockState, server, setMockOrders, signInAs } from '../../test/server'

const DEFAULT_ORDERS = [pendingOrderFixture, processingOrderFixture, deliveredOrderFixture]

function ordersPayload(items = DEFAULT_ORDERS.map(toOrderSummary)) {
  return {
    data: items,
    links: { first: null, last: null, prev: null, next: null },
    meta: {
      current_page: 1,
      from: items.length > 0 ? 1 : null,
      last_page: 1,
      per_page: 20,
      to: items.length > 0 ? items.length : null,
      total: items.length,
    },
  }
}

function orderRow(orderNumber: string): HTMLElement {
  const link = within(getMain()).getByRole('link', { name: orderNumber })
  const row = link.closest('tr')

  if (!(row instanceof HTMLElement)) {
    throw new Error(`Could not find the order row for ${orderNumber}`)
  }

  return row
}

function region(name: string): HTMLElement {
  return screen.getByRole('region', { name })
}

describe('OrdersPage', () => {
  it('renders orders newest first with customer, status, payment, totals, and links', async () => {
    signInAs(adminUser)
    renderApp('/admin/orders')

    expect(await screen.findByRole('heading', { level: 1, name: 'Orders' })).toBeInTheDocument()
    expect(document.title).toBe('Orders — Veyra')
    expect(await screen.findByText('Showing 1–3 of 3 orders')).toBeInTheDocument()

    const table = screen.getByRole('table', { name: 'Customer orders' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    expect(rows.map((row) => within(row).getByRole('link', { name: /^VY-/ }).textContent)).toEqual([
      pendingOrderFixture.order_number,
      processingOrderFixture.order_number,
      deliveredOrderFixture.order_number,
    ])

    const pendingRow = orderRow(pendingOrderFixture.order_number)
    expect(within(pendingRow).getByText('Maya Collins')).toBeInTheDocument()
    expect(within(pendingRow).getByText('customer@veyra.test')).toBeInTheDocument()
    expect(within(pendingRow).getByText('Pending')).toBeInTheDocument()
    expect(within(pendingRow).getByText('Payment pending')).toBeInTheDocument()
    expect(within(pendingRow).getByText('3 items')).toBeInTheDocument()
    expect(within(pendingRow).getByText('$213')).toBeInTheDocument()
    expect(within(pendingRow).getByText('May 10, 2026 · 2:30 PM UTC')).toBeInTheDocument()
    expect(
      within(pendingRow).getByRole('link', {
        name: `View order ${pendingOrderFixture.order_number}`,
      }),
    ).toHaveAttribute('href', '/admin/orders/101')

    const processingRow = orderRow(processingOrderFixture.order_number)
    expect(within(processingRow).getByText('Processing')).toBeInTheDocument()
    expect(within(processingRow).getByText('2 items')).toBeInTheDocument()
    expect(within(processingRow).getByText('$137')).toBeInTheDocument()

    const deliveredRow = orderRow(deliveredOrderFixture.order_number)
    expect(within(deliveredRow).getByText('Delivered')).toBeInTheDocument()
    expect(within(deliveredRow).getByText('Paid')).toBeInTheDocument()
    expect(within(deliveredRow).getByText('$64')).toBeInTheDocument()
  })

  it('syncs filters and sort with the URL, shows empty matches, and clears filters', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router } = renderApp('/admin/orders')

    await screen.findByText('Showing 1–3 of 3 orders')

    await user.selectOptions(screen.getByLabelText('Order status'), 'processing')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?status=processing')
    })
    expect(await screen.findByText('Showing 1–1 of 1 order')).toBeInTheDocument()
    expect(orderRow(processingOrderFixture.order_number)).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Payment'), 'pending')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?status=processing&payment_status=pending')
    })
    expect(await screen.findByText('Showing 1–1 of 1 order')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Sort by'), 'total_asc')
    await waitFor(() => {
      expect(router.state.location.search).toBe(
        '?status=processing&payment_status=pending&sort=total_asc',
      )
    })
    expect(await screen.findByText('Showing 1–1 of 1 order')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Order status'), 'delivered')
    await waitFor(() => {
      expect(router.state.location.search).toBe(
        '?status=delivered&payment_status=pending&sort=total_asc',
      )
    })
    expect(
      await screen.findByRole('heading', { name: 'No orders match these filters' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()

    const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' })
    await user.click(clearButtons[0] as HTMLElement)
    await waitFor(() => {
      expect(router.state.location.search).toBe('')
    })
    expect(await screen.findByText('Showing 1–3 of 3 orders')).toBeInTheDocument()
    expect(screen.queryByText('Filters active')).toBeNull()
  })

  it('sorts orders by total ascending and debounces search across order number and customer', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router } = renderApp('/admin/orders?page=2&per_page=2')

    expect(await screen.findByText('Showing 3–3 of 3 orders')).toBeInTheDocument()
    expect(orderRow(deliveredOrderFixture.order_number)).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Sort by'), 'total_asc')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?sort=total_asc&per_page=2')
    })
    expect(await screen.findByText('Showing 1–2 of 3 orders')).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Customer orders' })
    expect(
      within(table)
        .getAllByRole('link', { name: /^VY-/ })
        .map((link) => link.textContent),
    ).toEqual([deliveredOrderFixture.order_number, processingOrderFixture.order_number])

    await typeInto(user, 'Search orders', '0000000002')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?search=0000000002&sort=total_asc&per_page=2')
    })
    expect(await screen.findByText('Showing 1–1 of 1 order')).toBeInTheDocument()
    expect(orderRow(processingOrderFixture.order_number)).toBeInTheDocument()
    expect(screen.getByText('Filters active')).toBeInTheDocument()

    await typeInto(user, 'Search orders', 'nobody@example.com')
    await waitFor(() => {
      expect(router.state.location.search).toBe(
        '?search=nobody%40example.com&sort=total_asc&per_page=2',
      )
    })
    expect(
      await screen.findByRole('heading', { name: 'No orders match these filters' }),
    ).toBeInTheDocument()
  })

  it('applies valid date ranges and blocks an inverted range', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router } = renderApp('/admin/orders')

    await screen.findByText('Showing 1–3 of 3 orders')

    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-05-01' } })
    await waitFor(() => {
      expect(router.state.location.search).toBe('?from=2026-05-01')
    })
    expect(await screen.findByText('Showing 1–2 of 2 orders')).toBeInTheDocument()
    expect(orderRow(pendingOrderFixture.order_number)).toBeInTheDocument()
    expect(orderRow(processingOrderFixture.order_number)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-04-30' } })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The end date must be on or after the start date. Adjust the end date first.',
    )
    expect(router.state.location.search).toBe('?from=2026-05-01')
    expect(screen.getByLabelText('To date')).toHaveValue('')

    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-05-05' } })
    await waitFor(() => {
      expect(router.state.location.search).toBe('?from=2026-05-01&to=2026-05-05')
    })
    expect(await screen.findByText('Showing 1–1 of 1 order')).toBeInTheDocument()
    expect(orderRow(processingOrderFixture.order_number)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('')
    })
    expect(await screen.findByText('Showing 1–3 of 3 orders')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('paginates orders and handles a page past the end', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router, unmount } = renderApp('/admin/orders?per_page=2')

    expect(await screen.findByText('Showing 1–2 of 3 orders')).toBeInTheDocument()
    const pagination = screen.getByRole('navigation', { name: 'Admin order pages' })
    expect(within(pagination).getByRole('button', { name: 'Previous page' })).toBeDisabled()

    await user.click(within(pagination).getByRole('button', { name: 'Next page' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=2&per_page=2')
    })
    expect(await screen.findByText('Showing 3–3 of 3 orders')).toBeInTheDocument()
    expect(orderRow(deliveredOrderFixture.order_number)).toBeInTheDocument()
    expect(
      within(screen.getByRole('navigation', { name: 'Admin order pages' })).getByRole('button', {
        name: 'Next page',
      }),
    ).toBeDisabled()

    unmount()

    const pastEnd = renderApp('/admin/orders?page=9&per_page=2')
    expect(
      await screen.findByRole('heading', { name: 'No orders on this page' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back to page 1' }))
    await waitFor(() => {
      expect(pastEnd.router.state.location.search).toBe('?per_page=2')
    })
    expect(await screen.findByText('Showing 1–2 of 3 orders')).toBeInTheDocument()
  })

  it('shows loading, error recovery, and an empty order queue', async () => {
    const user = userEvent.setup()
    let attempts = 0

    server.use(
      http.get('/api/v1/admin/orders', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'Order service is offline.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json(ordersPayload())
      }),
    )

    signInAs(adminUser)
    const { unmount } = renderApp('/admin/orders')

    expect(await screen.findByRole('heading', { level: 1, name: 'Orders' })).toBeInTheDocument()
    expect(screen.getByText('Loading orders…')).toBeInTheDocument()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load orders')
    expect(alert).toHaveTextContent('Order service is offline.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Showing 1–3 of 3 orders')).toBeInTheDocument()
    expect(attempts).toBe(2)

    unmount()
    server.resetHandlers()
    setMockOrders([])
    renderApp('/admin/orders')

    expect(await screen.findByRole('heading', { name: 'No orders yet' })).toBeInTheDocument()
    expect(screen.getByText('Showing 0–0 of 0 orders')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe('OrderDetailPage', () => {
  it('renders a pending order with items, timeline, shipping, note, and available actions', async () => {
    signInAs(adminUser)
    renderApp('/admin/orders/101')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: pendingOrderFixture.order_number,
      }),
    ).toBeInTheDocument()
    expect(document.title).toBe(`Order ${pendingOrderFixture.order_number} — Veyra`)
    expect(screen.getAllByText('Pending').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Payment pending')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Back to orders' })[0]).toHaveAttribute(
      'href',
      '/admin/orders',
    )

    const statusSection = region('Update status')
    expect(
      within(statusSection).getByRole('button', { name: 'Start processing' }),
    ).toBeInTheDocument()
    expect(within(statusSection).getByRole('button', { name: 'Cancel order' })).toBeInTheDocument()

    const itemsSection = region('Items')
    expect(within(itemsSection).getByText('3 items')).toBeInTheDocument()
    expect(within(itemsSection).getByRole('link', { name: 'Aria Desk Lamp' })).toHaveAttribute(
      'href',
      '/admin/products/1/edit',
    )
    expect(within(itemsSection).getByText('SKU VY-LGT-001')).toBeInTheDocument()
    expect(within(itemsSection).getByText('Qty 1 × $129 each')).toBeInTheDocument()
    expect(within(itemsSection).getByText('$129')).toBeInTheDocument()
    expect(within(itemsSection).getByRole('link', { name: 'Canvas Market Tote' })).toHaveAttribute(
      'href',
      '/admin/products/5/edit',
    )
    expect(within(itemsSection).getByText('Qty 2 × $42 each')).toBeInTheDocument()
    expect(within(itemsSection).getByText('$84')).toBeInTheDocument()

    const timeline = region('Order timeline')
    expect(within(timeline).getByText('Order placed')).toBeInTheDocument()
    expect(within(timeline).getByText('Updated by Maya Collins')).toBeInTheDocument()

    const summary = region('Summary')
    expect(within(summary).getAllByText('$213')).toHaveLength(2)
    expect(within(summary).getByText('Subtotal')).toBeInTheDocument()
    expect(within(summary).getByText('Free')).toBeInTheDocument()
    expect(within(summary).getByText('Cash on delivery')).toBeInTheDocument()
    expect(within(summary).getByText('Pay in cash when the order arrives.')).toBeInTheDocument()

    const customer = region('Customer')
    expect(within(customer).getByRole('link', { name: 'Maya Collins' })).toHaveAttribute(
      'href',
      '/admin/customers/2',
    )
    expect(within(customer).getByRole('link', { name: 'customer@veyra.test' })).toHaveAttribute(
      'href',
      'mailto:customer@veyra.test',
    )
    expect(within(customer).getByRole('link', { name: 'View customer' })).toHaveAttribute(
      'href',
      '/admin/customers/2',
    )

    const shipping = region('Delivery address')
    expect(within(shipping).getByText('Maya Collins')).toBeInTheDocument()
    expect(within(shipping).getByText('+1 555 014 2020')).toBeInTheDocument()
    expect(within(shipping).getByText('24 Mercer Street')).toBeInTheDocument()
    expect(within(shipping).getByText('Apt 4B')).toBeInTheDocument()
    expect(within(shipping).getByText('Portland, Oregon 97204')).toBeInTheDocument()
    expect(within(shipping).getByText('US')).toBeInTheDocument()

    const note = region('Customer note')
    expect(within(note).getByText('Leave with the front desk if I am out.')).toBeInTheDocument()
  })

  it('transitions a pending order to processing with a custom timeline note', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    renderApp('/admin/orders/101')

    await screen.findByRole('heading', {
      level: 1,
      name: pendingOrderFixture.order_number,
    })
    await user.click(screen.getByRole('button', { name: 'Start processing' }))

    const dialog = await screen.findByRole('dialog', {
      name: 'Start processing this order?',
    })
    expect(dialog).toHaveTextContent(
      'The customer will see that their order is being prepared for fulfilment.',
    )
    expect(within(dialog).getByText('0/500 characters')).toBeInTheDocument()
    expect(
      within(dialog).getByText(
        'Leave blank to use “Order accepted for fulfillment”. Shown to the customer on their order page.',
      ),
    ).toBeInTheDocument()

    await user.type(
      within(dialog).getByLabelText('Timeline note (optional)'),
      'Packed and ready for courier',
    )
    expect(within(dialog).getByText('28/500 characters')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Start processing' }))

    expect(await screen.findByText('Order accepted')).toBeInTheDocument()
    expect(
      screen.getByText(`Order ${pendingOrderFixture.order_number} is now processing.`),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    expect(screen.queryByRole('button', { name: 'Start processing' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Mark as shipped' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancel order' })).toBeInTheDocument()
    expect(
      within(region('Order timeline')).getByText('Packed and ready for courier'),
    ).toBeInTheDocument()
    expect(within(region('Order timeline')).getAllByText('Updated by Veyra Admin')).toHaveLength(1)

    expect(mockState.orders[0]?.status).toBe('processing')
    expect(mockState.orders[0]?.status_history.at(-1)).toMatchObject({
      from_status: 'pending',
      to_status: 'processing',
      note: 'Packed and ready for courier',
      changed_by: { id: adminUser.id, name: adminUser.name },
    })
  })

  it('cancels an order with the default note, restocks inventory, and waives payment', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    renderApp('/admin/orders/102')

    await screen.findByRole('heading', {
      level: 1,
      name: processingOrderFixture.order_number,
    })
    expect(screen.getByText('Pay in cash when the order arrives.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancel order' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cancel this order?' })
    expect(dialog).toHaveTextContent(
      'The customer will see that the order was cancelled, and reserved stock will be returned to inventory. This cannot be undone.',
    )
    expect(
      within(dialog).getByText('Cancelling returns every item in this order to inventory.'),
    ).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel order' }))

    expect(await screen.findByText('Order cancelled')).toBeInTheDocument()
    expect(
      screen.getByText(`Order ${processingOrderFixture.order_number} is now cancelled.`),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    expect(screen.queryByRole('button', { name: 'Mark as shipped' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancel order' })).toBeNull()
    expect(
      screen.getByText(
        'This order was cancelled and is now closed. No further status changes are possible.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('No payment due')).toBeInTheDocument()
    expect(screen.getByText('This order was cancelled — no payment is due.')).toBeInTheDocument()
    expect(
      within(region('Order timeline')).getByText('Order cancelled by administrator'),
    ).toBeInTheDocument()

    expect(mockState.orders[1]?.status).toBe('cancelled')
    expect(mockState.orders[1]?.payment_status).toBe('pending')
    expect(mockState.products.find((product) => product.id === 2)?.stock_quantity).toBe(21)
    expect(mockState.products.find((product) => product.id === 4)?.stock_quantity).toBe(4)
  })

  it('shows closed delivered orders as paid with no available transitions', async () => {
    signInAs(adminUser)
    renderApp('/admin/orders/103')

    await screen.findByRole('heading', {
      level: 1,
      name: deliveredOrderFixture.order_number,
    })

    expect(
      screen.getByText(
        'This order has been delivered and is now closed. No further status changes are possible.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('This order has been paid in full.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark as delivered' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cancel order' })).toBeNull()

    const timeline = region('Order timeline')
    expect(within(timeline).getAllByText('Updated by Veyra Admin')).toHaveLength(3)
    expect(within(timeline).getByText('Order delivered and payment collected')).toBeInTheDocument()
  })

  it('keeps transition errors in the dialog and allows going back', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    server.use(
      http.patch('/api/v1/admin/orders/101/status', () =>
        HttpResponse.json(
          {
            message: 'Orders cannot transition from "pending" to "processing".',
            code: 'invalid_order_transition',
          },
          { status: 409 },
        ),
      ),
    )
    renderApp('/admin/orders/101')

    await screen.findByRole('heading', {
      level: 1,
      name: pendingOrderFixture.order_number,
    })
    await user.click(screen.getByRole('button', { name: 'Start processing' }))
    const dialog = await screen.findByRole('dialog', {
      name: 'Start processing this order?',
    })
    await user.type(within(dialog).getByLabelText('Timeline note (optional)'), 'Please prepare')
    await user.click(within(dialog).getByRole('button', { name: 'Start processing' }))

    expect(
      await screen.findByText('Orders cannot transition from "pending" to "processing".'),
    ).toBeInTheDocument()
    const refreshedDialog = await screen.findByRole('dialog', {
      name: 'Start processing this order?',
    })
    expect(mockState.orders[0]?.status).toBe('pending')
    expect(within(refreshedDialog).getByLabelText('Timeline note (optional)')).toHaveValue(
      'Please prepare',
    )

    await user.click(within(refreshedDialog).getByRole('button', { name: 'Go back' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(screen.getByRole('button', { name: 'Start processing' })).toBeInTheDocument()
  })

  it('shows not-found, forbidden, and retryable error states', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { unmount } = renderApp('/admin/orders/999')

    expect(
      await screen.findByRole('heading', { name: 'We could not find that order' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Back to orders' })[0]).toHaveAttribute(
      'href',
      '/admin/orders',
    )
    unmount()

    server.use(
      http.get('/api/v1/admin/orders/101', () =>
        HttpResponse.json(
          { message: 'This action is unauthorized.', code: 'forbidden' },
          { status: 403 },
        ),
      ),
    )
    const forbidden = renderApp('/admin/orders/101')
    expect(
      await screen.findByRole('heading', {
        name: 'You do not have permission to view this order',
      }),
    ).toBeInTheDocument()
    forbidden.unmount()

    server.resetHandlers()
    signInAs(adminUser)
    let attempts = 0

    server.use(
      http.get('/api/v1/admin/orders/101', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'Order lookup timed out.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json({ data: cloneFixture(pendingOrderFixture) })
      }),
    )

    renderApp('/admin/orders/101')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load this order')
    expect(alert).toHaveTextContent('Order lookup timed out.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: pendingOrderFixture.order_number,
      }),
    ).toBeInTheDocument()
    expect(attempts).toBe(2)
  })
})
