import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import {
  adminUser,
  deliveredOrderFixture,
  pendingOrderFixture,
  processingOrderFixture,
  toOrderSummary,
} from '../../test/fixtures'
import { getMain, typeInto } from '../../test/helpers'
import { renderApp } from '../../test/render'
import { mockState, server, setMockCustomers, signInAs } from '../../test/server'

const DEFAULT_ORDERS = [pendingOrderFixture, processingOrderFixture, deliveredOrderFixture]

function customerSummaries() {
  return [
    {
      id: 3,
      name: 'Elliot Ward',
      email: 'disabled@veyra.test',
      is_active: false,
      created_at: '2026-01-20T11:30:00.000Z',
      orders_count: 0,
      total_spent_cents: 0,
      last_order_at: null,
    },
    {
      id: 2,
      name: 'Maya Collins',
      email: 'customer@veyra.test',
      is_active: true,
      created_at: '2026-01-15T09:00:00.000Z',
      orders_count: 3,
      total_spent_cents: 41_400,
      last_order_at: '2026-05-10T14:30:00.000Z',
    },
  ]
}

function customersPayload() {
  const items = customerSummaries()
  return {
    data: items,
    links: { first: null, last: null, prev: null, next: null },
    meta: {
      current_page: 1,
      from: 1,
      last_page: 1,
      per_page: 20,
      to: items.length,
      total: items.length,
    },
  }
}

function mayaDetail() {
  return {
    ...customerSummaries()[1],
    recent_orders: DEFAULT_ORDERS.map(toOrderSummary),
  }
}

function customerRow(name: string): HTMLElement {
  const link = within(getMain()).getByRole('link', { name })
  const row = link.closest('tr')

  if (!(row instanceof HTMLElement)) {
    throw new Error(`Could not find the customer row for ${name}`)
  }

  return row
}

function statCard(label: string): HTMLElement {
  const labelElement = within(getMain()).getByText(label, { selector: 'p' })
  const card = labelElement.parentElement?.parentElement

  if (!(card instanceof HTMLElement)) {
    throw new Error(`Could not find the stat card for ${label}`)
  }

  return card
}

function region(name: string): HTMLElement {
  return screen.getByRole('region', { name })
}

describe('CustomersPage', () => {
  it('renders customers newest first with avatars, status, order stats, and links', async () => {
    signInAs(adminUser)
    renderApp('/admin/customers')

    expect(await screen.findByRole('heading', { level: 1, name: 'Customers' })).toBeInTheDocument()
    expect(document.title).toBe('Customers — Veyra')
    expect(await screen.findByText('Showing 1–2 of 2 customers')).toBeInTheDocument()

    const table = screen.getByRole('table', { name: 'Registered Veyra customers' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(
      rows.map((row) => within(row).getByRole('link', { name: /^(Elliot|Maya)/ }).textContent),
    ).toEqual(['Elliot Ward', 'Maya Collins'])

    const elliotRow = customerRow('Elliot Ward')
    expect(within(elliotRow).getByText('EW')).toBeInTheDocument()
    expect(within(elliotRow).getByText('disabled@veyra.test')).toBeInTheDocument()
    expect(within(elliotRow).getByText('Inactive')).toBeInTheDocument()
    expect(within(elliotRow).getByText('0')).toBeInTheDocument()
    expect(within(elliotRow).getByText('$0')).toBeInTheDocument()
    expect(within(elliotRow).getByText('No orders yet')).toBeInTheDocument()
    expect(within(elliotRow).getByRole('link', { name: 'View Elliot Ward' })).toHaveAttribute(
      'href',
      '/admin/customers/3',
    )

    const mayaRow = customerRow('Maya Collins')
    expect(within(mayaRow).getByText('MC')).toBeInTheDocument()
    expect(within(mayaRow).getByText('customer@veyra.test')).toBeInTheDocument()
    expect(within(mayaRow).getByText('Active')).toBeInTheDocument()
    expect(within(mayaRow).getByText('3')).toBeInTheDocument()
    expect(within(mayaRow).getByText('$414')).toBeInTheDocument()
    expect(within(mayaRow).getByText('May 10, 2026 · 2:30 PM UTC')).toBeInTheDocument()
    expect(within(mayaRow).getByRole('link', { name: 'View Maya Collins' })).toHaveAttribute(
      'href',
      '/admin/customers/2',
    )
  })

  it('syncs filters and sort with the URL and clears them', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router } = renderApp('/admin/customers')

    await screen.findByText('Showing 1–2 of 2 customers')

    await user.selectOptions(screen.getByLabelText('Sort by'), 'name_desc')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?sort=name_desc')
    })
    expect(await screen.findByText('Showing 1–2 of 2 customers')).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Registered Veyra customers' })
    expect(
      within(table)
        .getAllByRole('link', { name: /^(Elliot|Maya)/ })
        .map((link) => link.textContent),
    ).toEqual(['Maya Collins', 'Elliot Ward'])

    await user.selectOptions(screen.getByLabelText('Account status'), 'active')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?status=active&sort=name_desc')
    })
    expect(await screen.findByText('Showing 1–1 of 1 customer')).toBeInTheDocument()
    expect(customerRow('Maya Collins')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Elliot Ward' })).toBeNull()

    await user.selectOptions(screen.getByLabelText('Account status'), 'inactive')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?status=inactive&sort=name_desc')
    })
    expect(await screen.findByText('Showing 1–1 of 1 customer')).toBeInTheDocument()
    expect(customerRow('Elliot Ward')).toBeInTheDocument()

    await typeInto(user, 'Search customers', 'maya')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?search=maya&status=inactive&sort=name_desc')
    })
    expect(
      await screen.findByRole('heading', { name: 'No customers match these filters' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()

    const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' })
    await user.click(clearButtons[0] as HTMLElement)
    await waitFor(() => {
      expect(router.state.location.search).toBe('')
    })
    expect(await screen.findByText('Showing 1–2 of 2 customers')).toBeInTheDocument()
    expect(screen.queryByText('Filters active')).toBeNull()
  })

  it('debounces search across name and email, resets the page, and clears search', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router } = renderApp('/admin/customers?page=2&per_page=1')

    expect(await screen.findByText('Showing 2–2 of 2 customers')).toBeInTheDocument()
    expect(customerRow('Maya Collins')).toBeInTheDocument()

    await typeInto(user, 'Search customers', 'maya')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?search=maya&per_page=1')
    })
    expect(await screen.findByText('Showing 1–1 of 1 customer')).toBeInTheDocument()
    expect(customerRow('Maya Collins')).toBeInTheDocument()
    expect(screen.getByText('Filters active')).toBeInTheDocument()

    await typeInto(user, 'Search customers', 'nobody@example.com')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?search=nobody%40example.com&per_page=1')
    })
    expect(
      await screen.findByRole('heading', { name: 'No customers match these filters' }),
    ).toBeInTheDocument()

    const clearButtons = await screen.findAllByRole('button', { name: 'Clear filters' })
    await user.click(clearButtons[0] as HTMLElement)
    await waitFor(() => {
      expect(router.state.location.search).toBe('?per_page=1')
    })
    expect(await screen.findByText('Showing 1–1 of 2 customers')).toBeInTheDocument()
    expect(customerRow('Elliot Ward')).toBeInTheDocument()
  })

  it('paginates customers and handles a page past the end', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router, unmount } = renderApp('/admin/customers?per_page=1')

    expect(await screen.findByText('Showing 1–1 of 2 customers')).toBeInTheDocument()
    const pagination = screen.getByRole('navigation', { name: 'Admin customer pages' })
    expect(within(pagination).getByRole('button', { name: 'Previous page' })).toBeDisabled()

    await user.click(within(pagination).getByRole('button', { name: 'Next page' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=2&per_page=1')
    })
    expect(await screen.findByText('Showing 2–2 of 2 customers')).toBeInTheDocument()
    expect(customerRow('Maya Collins')).toBeInTheDocument()
    expect(
      within(screen.getByRole('navigation', { name: 'Admin customer pages' })).getByRole('button', {
        name: 'Next page',
      }),
    ).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Previous page' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?per_page=1')
    })
    expect(await screen.findByText('Showing 1–1 of 2 customers')).toBeInTheDocument()

    unmount()

    const pastEnd = renderApp('/admin/customers?page=9&per_page=1')
    expect(
      await screen.findByRole('heading', { name: 'No customers on this page' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back to page 1' }))
    await waitFor(() => {
      expect(pastEnd.router.state.location.search).toBe('?per_page=1')
    })
    expect(await screen.findByText('Showing 1–1 of 2 customers')).toBeInTheDocument()
  })

  it('shows loading, error recovery, and an empty customer list', async () => {
    const user = userEvent.setup()
    let attempts = 0

    server.use(
      http.get('/api/v1/admin/customers', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'Customer directory is offline.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json(customersPayload())
      }),
    )

    signInAs(adminUser)
    const { unmount } = renderApp('/admin/customers')

    expect(await screen.findByRole('heading', { level: 1, name: 'Customers' })).toBeInTheDocument()
    expect(screen.getByText('Loading customers…')).toBeInTheDocument()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load customers')
    expect(alert).toHaveTextContent('Customer directory is offline.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Showing 1–2 of 2 customers')).toBeInTheDocument()
    expect(attempts).toBe(2)

    unmount()
    server.resetHandlers()
    setMockCustomers([])
    renderApp('/admin/customers')

    expect(await screen.findByRole('heading', { name: 'No customers yet' })).toBeInTheDocument()
    expect(screen.getByText('Showing 0–0 of 0 customers')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe('CustomerDetailPage', () => {
  it('renders an active customer profile, stats, recent orders, and account details', async () => {
    signInAs(adminUser)
    renderApp('/admin/customers/2')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Maya Collins' }),
    ).toBeInTheDocument()
    expect(document.title).toBe('Maya Collins — Veyra')
    expect(
      screen.getByText('Customer since Jan 15, 2026 · customer@veyra.test'),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Back to customers' })[0]).toHaveAttribute(
      'href',
      '/admin/customers',
    )
    expect(screen.queryByRole('alert')).toBeNull()

    const ordersCard = statCard('Orders')
    expect(within(ordersCard).getByText('3 orders')).toBeInTheDocument()
    expect(within(ordersCard).getByText('Excludes cancelled orders')).toBeInTheDocument()

    const spentCard = statCard('Total spent')
    expect(within(spentCard).getByText('$414')).toBeInTheDocument()

    const averageCard = statCard('Average order')
    expect(within(averageCard).getByText('$138')).toBeInTheDocument()
    expect(within(averageCard).getByText('Across 3 orders')).toBeInTheDocument()

    const lastOrderCard = statCard('Last order')
    expect(within(lastOrderCard).getByText('May 10, 2026')).toBeInTheDocument()
    expect(within(lastOrderCard).getByText('May 10, 2026 · 2:30 PM UTC')).toBeInTheDocument()

    const recentOrders = region('Recent orders')
    expect(within(recentOrders).getByRole('link', { name: 'All in orders' })).toHaveAttribute(
      'href',
      '/admin/orders?search=customer%40veyra.test',
    )
    const table = within(recentOrders).getByRole('table', {
      name: 'Recent orders for Maya Collins',
    })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    expect(rows.map((row) => within(row).getByRole('link').textContent)).toEqual([
      pendingOrderFixture.order_number,
      processingOrderFixture.order_number,
      deliveredOrderFixture.order_number,
    ])
    expect(within(rows[0] as HTMLElement).getByText('3 items')).toBeInTheDocument()
    expect(within(rows[0] as HTMLElement).getByText('Pending')).toBeInTheDocument()
    expect(within(rows[0] as HTMLElement).getByText('Payment pending')).toBeInTheDocument()
    expect(within(rows[0] as HTMLElement).getByText('$213')).toBeInTheDocument()
    expect(within(rows[0] as HTMLElement).getByRole('link')).toHaveAttribute(
      'href',
      '/admin/orders/101',
    )
    expect(within(rows[2] as HTMLElement).getByText('Delivered')).toBeInTheDocument()
    expect(within(rows[2] as HTMLElement).getByText('Paid')).toBeInTheDocument()
    expect(within(rows[2] as HTMLElement).getByText('$64')).toBeInTheDocument()

    const account = region('Account')
    expect(within(account).getByRole('link', { name: 'customer@veyra.test' })).toHaveAttribute(
      'href',
      'mailto:customer@veyra.test',
    )
    expect(within(account).getByText('Customer ID')).toBeInTheDocument()
    expect(within(account).getByText('#2')).toBeInTheDocument()
    expect(within(account).getByText('Jan 15, 2026')).toBeInTheDocument()
    expect(within(account).getByText('Active')).toBeInTheDocument()

    const access = region('Account access')
    expect(
      within(access).getByText(
        'This customer can sign in, place orders, and view their order history.',
      ),
    ).toBeInTheDocument()
    expect(within(access).getByRole('button', { name: 'Deactivate customer' })).toBeInTheDocument()
    expect(
      within(access).getByText(
        'Deactivation blocks sign-in and new orders. Existing orders stay intact.',
      ),
    ).toBeInTheDocument()
  })

  it('deactivates and reactivates a customer after confirmation', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    renderApp('/admin/customers/2')

    await screen.findByRole('heading', { level: 1, name: 'Maya Collins' })

    await user.click(screen.getByRole('button', { name: 'Deactivate customer' }))
    const deactivateDialog = await screen.findByRole('dialog', {
      name: 'Deactivate this customer?',
    })
    expect(deactivateDialog).toHaveTextContent(
      'Maya Collins will no longer be able to sign in or place new orders. Their order history stays intact.',
    )
    expect(
      within(deactivateDialog).getByRole('button', { name: 'Keep active' }),
    ).toBeInTheDocument()

    await user.click(within(deactivateDialog).getByRole('button', { name: 'Deactivate customer' }))

    expect(await screen.findByText('Customer deactivated')).toBeInTheDocument()
    expect(
      screen.getByText('Maya Collins can no longer sign in or place new orders.'),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    const warning = await screen.findByText('This account is deactivated')
    expect(warning.closest('[role="alert"]')).toHaveTextContent(
      'Maya Collins cannot sign in or place new orders. Their existing orders and history are kept intact, and you can reactivate the account at any time.',
    )
    expect(screen.getAllByText('Inactive').length).toBeGreaterThanOrEqual(2)
    const access = region('Account access')
    expect(
      within(access).getByText(
        'This customer cannot sign in or place new orders while deactivated.',
      ),
    ).toBeInTheDocument()
    expect(within(access).getByRole('button', { name: 'Reactivate customer' })).toBeInTheDocument()
    expect(mockState.customers.find((customer) => customer.id === 2)?.is_active).toBe(false)

    await user.click(within(access).getByRole('button', { name: 'Reactivate customer' }))
    const reactivateDialog = await screen.findByRole('dialog', {
      name: 'Reactivate this customer?',
    })
    expect(reactivateDialog).toHaveTextContent(
      'Maya Collins will be able to sign in and place orders again right away.',
    )
    expect(
      within(reactivateDialog).getByRole('button', { name: 'Keep deactivated' }),
    ).toBeInTheDocument()

    await user.click(within(reactivateDialog).getByRole('button', { name: 'Reactivate customer' }))

    expect(await screen.findByText('Customer reactivated')).toBeInTheDocument()
    expect(screen.getByText('Maya Collins can sign in and place orders again.')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(screen.queryByText('This account is deactivated')).toBeNull()
    expect(screen.getByRole('button', { name: 'Deactivate customer' })).toBeInTheDocument()
    expect(screen.queryByText('Inactive')).toBeNull()
    expect(mockState.customers.find((customer) => customer.id === 2)?.is_active).toBe(true)
  })

  it('renders an inactive customer with zero stats and an empty order history', async () => {
    signInAs(adminUser)
    renderApp('/admin/customers/3')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Elliot Ward' }),
    ).toBeInTheDocument()

    const warning = screen.getByText('This account is deactivated')
    expect(warning.closest('[role="alert"]')).toHaveTextContent(
      'Elliot Ward cannot sign in or place new orders.',
    )
    expect(screen.getAllByText('Inactive').length).toBeGreaterThanOrEqual(2)
    expect(within(statCard('Orders')).getByText('0 orders')).toBeInTheDocument()
    expect(within(statCard('Total spent')).getByText('$0')).toBeInTheDocument()
    expect(within(statCard('Average order')).getByText('$0')).toBeInTheDocument()
    expect(
      within(statCard('Average order')).getByText('No completed orders yet'),
    ).toBeInTheDocument()
    expect(within(statCard('Last order')).getByText('Never')).toBeInTheDocument()
    expect(
      within(statCard('Last order')).getByText('This customer has not ordered yet'),
    ).toBeInTheDocument()

    const recentOrders = region('Recent orders')
    expect(within(recentOrders).getByText('No orders yet')).toBeInTheDocument()
    expect(
      within(recentOrders).getByText(
        'When Elliot Ward checks out, their orders will appear here and in the orders queue.',
      ),
    ).toBeInTheDocument()
    expect(within(recentOrders).queryByRole('table')).toBeNull()
    expect(within(region('Account')).getByText('#3')).toBeInTheDocument()
    expect(within(region('Account')).getByText('Jan 20, 2026')).toBeInTheDocument()
    expect(
      within(region('Account access')).getByRole('button', { name: 'Reactivate customer' }),
    ).toBeInTheDocument()
  })

  it('keeps update failures in the dialog and reports a 404 with a toast', async () => {
    const user = userEvent.setup()
    server.use(
      http.patch('/api/v1/admin/customers/2', () =>
        HttpResponse.json(
          { message: 'Customer service is unavailable.', code: 'server_error' },
          { status: 500 },
        ),
      ),
    )
    signInAs(adminUser)
    renderApp('/admin/customers/2')

    await screen.findByRole('heading', { level: 1, name: 'Maya Collins' })
    await user.click(screen.getByRole('button', { name: 'Deactivate customer' }))
    const dialog = await screen.findByRole('dialog', { name: 'Deactivate this customer?' })
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate customer' }))

    expect(await within(dialog).findByText('Customer service is unavailable.')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Deactivate this customer?' })).toBeInTheDocument()
    expect(mockState.customers.find((customer) => customer.id === 2)?.is_active).toBe(true)

    await user.click(within(dialog).getByRole('button', { name: 'Keep active' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    server.resetHandlers()
    server.use(
      http.patch('/api/v1/admin/customers/2', () =>
        HttpResponse.json({ message: 'Customer not found.', code: 'not_found' }, { status: 404 }),
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Deactivate customer' }))
    const notFoundDialog = await screen.findByRole('dialog', {
      name: 'Deactivate this customer?',
    })
    await user.click(within(notFoundDialog).getByRole('button', { name: 'Deactivate customer' }))

    expect(await screen.findByText('Customer not found')).toBeInTheDocument()
    expect(
      screen.getByText(
        'This customer may have been removed. Refresh the customer list to continue.',
      ),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(mockState.customers.find((customer) => customer.id === 2)?.is_active).toBe(true)
  })

  it('shows not-found, forbidden, and retryable error states', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { unmount } = renderApp('/admin/customers/999')

    expect(
      await screen.findByRole('heading', { name: 'We could not find that customer' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Back to customers' })[0]).toHaveAttribute(
      'href',
      '/admin/customers',
    )
    unmount()

    server.use(
      http.get('/api/v1/admin/customers/2', () =>
        HttpResponse.json(
          { message: 'This action is unauthorized.', code: 'forbidden' },
          { status: 403 },
        ),
      ),
    )
    const forbidden = renderApp('/admin/customers/2')
    expect(
      await screen.findByRole('heading', {
        name: 'You do not have permission to view this customer',
      }),
    ).toBeInTheDocument()
    forbidden.unmount()

    server.resetHandlers()
    signInAs(adminUser)
    let attempts = 0

    server.use(
      http.get('/api/v1/admin/customers/2', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'Customer lookup timed out.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json({ data: mayaDetail() })
      }),
    )

    renderApp('/admin/customers/2')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load this customer')
    expect(alert).toHaveTextContent('Customer lookup timed out.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Maya Collins' }),
    ).toBeInTheDocument()
    expect(attempts).toBe(2)
  })
})
