import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { DashboardMetrics } from '../../lib/types'
import { adminUser, customerUser } from '../../test/fixtures'
import { getMain } from '../../test/helpers'
import { renderApp } from '../../test/render'
import { mockState, server, signInAs } from '../../test/server'

const PENDING_NUMBER = 'VY-01J9DEMOORDER0000000001'
const PROCESSING_NUMBER = 'VY-01J9DEMOORDER0000000002'
const DELIVERED_NUMBER = 'VY-01J9DEMOORDER0000000003'

function zeroDashboard(period = 30): DashboardMetrics {
  const end = Date.UTC(2026, 4, 12)

  return {
    period,
    currency: 'USD',
    generated_at: '2026-05-12T12:00:00.000Z',
    summary: {
      revenue_cents: 0,
      orders_count: 0,
      average_order_value_cents: 0,
      pending_orders_count: 0,
      customers_count: 0,
      low_stock_products_count: 0,
    },
    sales_series: Array.from({ length: period }, (_, index) => ({
      date: new Date(end - (period - 1 - index) * 86_400_000).toISOString().slice(0, 10),
      revenue_cents: 0,
      orders_count: 0,
    })),
    recent_orders: [],
    top_products: [],
    low_stock: [],
  }
}

function statCard(label: string): HTMLElement {
  const labelElement = within(getMain()).getByText(label, { selector: 'p' })
  const card = labelElement.closest('a') ?? labelElement.parentElement?.parentElement

  if (!(card instanceof HTMLElement)) {
    throw new Error(`Could not find the stat card for ${label}`)
  }

  return card
}

function region(name: string): HTMLElement {
  return screen.getByRole('region', { name })
}

describe('Admin access and shell', () => {
  it('redirects guests to login with the requested admin destination', async () => {
    const { router } = renderApp('/admin/dashboard?period=7')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in to Veyra' }),
    ).toBeInTheDocument()

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toBe('?redirect=%2Fadmin%2Fdashboard%3Fperiod%3D7')
    expect(screen.queryByRole('navigation', { name: 'Admin' })).toBeNull()
    expect(screen.queryByRole('heading', { level: 1, name: 'Dashboard' })).toBeNull()
  })

  it('shows a 403 page to signed-in customers without rendering the admin shell', async () => {
    signInAs(customerUser)
    const { router } = renderApp('/admin/products')

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'This area is for Veyra administrators',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('403')).toBeInTheDocument()
    expect(document.title).toBe('Access restricted — Veyra')
    expect(router.state.location.pathname).toBe('/admin/products')
    expect(screen.queryByRole('navigation', { name: 'Admin' })).toBeNull()
    expect(screen.queryByRole('heading', { level: 1, name: 'Products' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Back to storefront' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'View your orders' })).toHaveAttribute(
      'href',
      '/account/orders',
    )
  })

  it('renders the admin shell for admins and redirects /admin to the dashboard', async () => {
    signInAs(adminUser)
    const { router } = renderApp('/admin')

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/admin/dashboard')
    })
    expect(router.state.location.search).toBe('')
    expect(document.title).toBe('Dashboard — Veyra')

    const adminNav = screen.getByRole('navigation', { name: 'Admin' })
    expect(within(adminNav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'href',
      '/admin/dashboard',
    )
    expect(within(adminNav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(adminNav).getByRole('link', { name: 'Products' })).toHaveAttribute(
      'href',
      '/admin/products',
    )
    expect(within(adminNav).getByRole('link', { name: 'Categories' })).toHaveAttribute(
      'href',
      '/admin/categories',
    )
    expect(within(adminNav).getByRole('link', { name: 'Orders' })).toHaveAttribute(
      'href',
      '/admin/orders',
    )
    expect(within(adminNav).getByRole('link', { name: 'Customers' })).toHaveAttribute(
      'href',
      '/admin/customers',
    )

    expect(screen.getByRole('link', { name: 'Veyra admin dashboard' })).toHaveAttribute(
      'href',
      '/admin/dashboard',
    )
    expect(screen.getByRole('link', { name: /view storefront/i })).toHaveAttribute('href', '/')
    expect(screen.getAllByText('Veyra Admin').length).toBeGreaterThan(0)
    expect(screen.getByText('admin@veyra.test')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(screen.getByRole('banner')).toBeInTheDocument()
  })

  it('opens the mobile navigation drawer with admin links and account controls', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    renderApp('/admin/dashboard')

    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })

    await user.click(screen.getByRole('button', { name: 'Open admin navigation' }))

    const dialog = await screen.findByRole('dialog', { name: 'Admin navigation' })
    expect(
      within(dialog).getByText('Manage the catalog, orders, and customers.'),
    ).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'Products' })).toHaveAttribute(
      'href',
      '/admin/products',
    )
    expect(within(dialog).getByRole('link', { name: 'Orders' })).toHaveAttribute(
      'href',
      '/admin/orders',
    )
    expect(within(dialog).getByText('admin@veyra.test')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Sign out' })).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Close admin navigation' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })

  it('signs an admin out, returns to the storefront, and clears cached admin queries', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router, queryClient } = renderApp('/admin/dashboard')

    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })
    expect(queryClient.getQueryCache().findAll({ queryKey: ['admin'] }).length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /objects that make a house feel like yours/i,
      }),
    ).toBeInTheDocument()
    expect(mockState.user).toBeNull()
    expect(queryClient.getQueryCache().findAll({ queryKey: ['admin'] })).toHaveLength(0)
    expect(within(screen.getByRole('banner')).queryByRole('link', { name: 'Admin' })).toBeNull()
    expect(
      await within(screen.getByRole('banner')).findByRole('link', { name: 'Sign in' }),
    ).toHaveAttribute('href', '/login')
  })

  it('shows admin navigation links in the storefront header only to admins', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { unmount } = renderApp('/')

    const header = screen.getByRole('banner')
    expect(await within(header).findByRole('link', { name: 'Admin' })).toHaveAttribute(
      'href',
      '/admin/dashboard',
    )

    await user.click(within(header).getByRole('button', { name: 'Open menu' }))
    const dialog = await screen.findByRole('dialog', { name: 'Menu' })
    expect(within(dialog).getByRole('link', { name: 'Admin dashboard' })).toHaveAttribute(
      'href',
      '/admin/dashboard',
    )
    unmount()

    signInAs(customerUser)
    renderApp('/')
    const customerHeader = screen.getByRole('banner')
    expect(await within(customerHeader).findByRole('link', { name: 'Orders' })).toHaveAttribute(
      'href',
      '/account/orders',
    )
    expect(within(customerHeader).queryByRole('link', { name: 'Admin' })).toBeNull()

    await user.click(within(customerHeader).getByRole('button', { name: 'Open menu' }))
    const customerDialog = await screen.findByRole('dialog', { name: 'Menu' })
    expect(within(customerDialog).queryByRole('link', { name: 'Admin dashboard' })).toBeNull()
  })
})

describe('DashboardPage', () => {
  it('shows KPI cards, sales chart, top products, low stock, and recent orders for 30 days', async () => {
    signInAs(adminUser)
    renderApp('/admin/dashboard')

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    await screen.findByRole('heading', { level: 2, name: 'Sales trend' })

    expect(within(statCard('Revenue')).getByText('$414')).toBeInTheDocument()
    expect(
      within(statCard('Revenue')).getByText('Last 30 days · paid and COD orders'),
    ).toBeInTheDocument()

    const ordersCard = statCard('Orders')
    expect(within(ordersCard).getByText('3')).toBeInTheDocument()
    expect(within(ordersCard).getByText('Last 30 days · excludes cancelled')).toBeInTheDocument()
    expect(ordersCard.tagName).toBe('A')
    expect(ordersCard).toHaveAttribute('href', '/admin/orders')

    expect(within(statCard('Avg. order value')).getByText('$138')).toBeInTheDocument()
    expect(
      within(statCard('Avg. order value')).getByText('Per order · last 30 days'),
    ).toBeInTheDocument()

    const pendingCard = statCard('Pending orders')
    expect(within(pendingCard).getByText('1')).toBeInTheDocument()
    expect(within(pendingCard).getByText('Waiting to be accepted')).toBeInTheDocument()
    expect(pendingCard).toHaveAttribute('href', '/admin/orders?status=pending')

    const customersCard = statCard('Customers')
    expect(within(customersCard).getByText('2')).toBeInTheDocument()
    expect(customersCard).toHaveAttribute('href', '/admin/customers')

    const lowStockCard = statCard('Low stock')
    expect(within(lowStockCard).getByText('2')).toBeInTheDocument()
    expect(lowStockCard).toHaveAttribute('href', '/admin/products?stock=low')

    const sales = region('Sales trend')
    expect(within(sales).getByText('Daily revenue across the last 30 days.')).toBeInTheDocument()
    expect(within(sales).getAllByText('$414').length).toBeGreaterThan(0)
    expect(
      within(sales).getByRole('img', {
        name: 'Sales trend over 30 days: $414 from 3 orders. Highest day: May 10, 2026 at $213.',
      }),
    ).toBeInTheDocument()
    expect(within(sales).getByText('View daily sales data')).toBeInTheDocument()

    const salesTable = within(sales).getByRole('table', {
      name: 'Daily sales for the selected period',
    })
    expect(within(salesTable).getAllByRole('row')).toHaveLength(31)
    const peakRow = within(salesTable).getByRole('rowheader', {
      name: 'May 10, 2026',
    }).parentElement
    expect(peakRow).not.toBeNull()
    expect(within(peakRow as HTMLElement).getByText('1')).toBeInTheDocument()
    expect(within(peakRow as HTMLElement).getByText('$213')).toBeInTheDocument()

    const topProducts = region('Top products')
    expect(
      within(topProducts).getByText('Best sellers by units during the last 30 days.'),
    ).toBeInTheDocument()
    const topProductLinks = within(topProducts)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('/admin/products/'))
    expect(topProductLinks.map((link) => link.textContent)).toEqual([
      'Canvas Market Tote',
      'Terra Stoneware Mug',
      'Aria Desk Lamp',
      'Linen Throw',
      'Folio Leather Notebook',
    ])
    expect(topProductLinks.map((link) => link.getAttribute('href'))).toEqual([
      '/admin/products/5/edit',
      '/admin/products/3/edit',
      '/admin/products/1/edit',
      '/admin/products/4/edit',
      '/admin/products/2/edit',
    ])
    expect(within(topProducts).getByText('SKU VY-ACC-001 · 2 units sold')).toBeInTheDocument()
    expect(within(topProducts).getByText('$84')).toBeInTheDocument()
    expect(within(topProducts).getByRole('link', { name: 'Products' })).toHaveAttribute(
      'href',
      '/admin/products',
    )

    const lowStock = region('Low stock')
    const lowStockLinks = within(lowStock)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('/admin/products/'))
    expect(lowStockLinks.map((link) => link.textContent)).toEqual([
      'Woven Floor Cushion',
      'Linen Throw',
    ])
    expect(lowStockLinks.map((link) => link.getAttribute('href'))).toEqual([
      '/admin/products/6/edit',
      '/admin/products/4/edit',
    ])
    expect(within(lowStock).getByText('SKU VY-TXT-002 · 0 left')).toBeInTheDocument()
    expect(within(lowStock).getByText('Out of stock')).toBeInTheDocument()
    expect(within(lowStock).getByText('SKU VY-TXT-001 · 3 left')).toBeInTheDocument()
    expect(within(lowStock).getByText('Low stock', { selector: 'span' })).toBeInTheDocument()
    expect(within(lowStock).getByRole('link', { name: 'View all' })).toHaveAttribute(
      'href',
      '/admin/products?stock=low',
    )

    const recentOrders = region('Recent orders')
    expect(
      within(recentOrders).getByText('The five latest orders across every status.'),
    ).toBeInTheDocument()
    expect(within(recentOrders).getByRole('link', { name: PENDING_NUMBER })).toHaveAttribute(
      'href',
      '/admin/orders/101',
    )
    expect(within(recentOrders).getByRole('link', { name: PROCESSING_NUMBER })).toHaveAttribute(
      'href',
      '/admin/orders/102',
    )
    expect(within(recentOrders).getByRole('link', { name: DELIVERED_NUMBER })).toHaveAttribute(
      'href',
      '/admin/orders/103',
    )
    const rows = within(recentOrders).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    expect(within(rows[0] as HTMLElement).getByText('Pending')).toBeInTheDocument()
    expect(within(rows[0] as HTMLElement).getByText('Payment pending')).toBeInTheDocument()
    expect(within(rows[0] as HTMLElement).getByText('$213')).toBeInTheDocument()
    expect(within(rows[0] as HTMLElement).getByText('May 10, 2026')).toBeInTheDocument()
    expect(within(rows[1] as HTMLElement).getByText('Processing')).toBeInTheDocument()
    expect(within(rows[1] as HTMLElement).getByText('Payment pending')).toBeInTheDocument()
    expect(within(rows[1] as HTMLElement).getByText('$137')).toBeInTheDocument()
    expect(within(rows[2] as HTMLElement).getByText('Delivered')).toBeInTheDocument()
    expect(within(rows[2] as HTMLElement).getByText('Paid')).toBeInTheDocument()
    expect(within(rows[2] as HTMLElement).getByText('$64')).toBeInTheDocument()
    expect(within(recentOrders).getByRole('link', { name: 'View all' })).toHaveAttribute(
      'href',
      '/admin/orders',
    )
  })

  it('syncs the selected period with the URL and refetches dashboard metrics', async () => {
    const user = userEvent.setup()
    const requestedPeriods: Array<string | null> = []

    server.use(
      http.get('/api/v1/admin/dashboard', ({ request }) => {
        const raw = new URL(request.url).searchParams.get('period')
        requestedPeriods.push(raw)
        return HttpResponse.json({ data: zeroDashboard(raw === '7' ? 7 : raw === '90' ? 90 : 30) })
      }),
    )

    signInAs(adminUser)
    const { router } = renderApp('/admin/dashboard?period=14')

    const thirtyDayButton = await screen.findByRole('button', { name: '30 days' })
    expect(thirtyDayButton).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'false')

    await waitFor(() => {
      expect(requestedPeriods).toEqual(['30'])
    })
    await screen.findByRole('img', { name: /Sales trend over 30 days/ })

    await user.click(screen.getByRole('button', { name: '7 days' }))

    await waitFor(() => {
      expect(router.state.location.search).toBe('?period=7')
    })
    await waitFor(() => {
      expect(requestedPeriods).toEqual(['30', '7'])
    })
    expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'false')
    expect(await screen.findByRole('img', { name: /Sales trend over 7 days/ })).toBeInTheDocument()
    expect(screen.getByText('Daily revenue across the last 7 days.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '90 days' }))

    await waitFor(() => {
      expect(router.state.location.search).toBe('?period=90')
    })
    await waitFor(() => {
      expect(requestedPeriods).toEqual(['30', '7', '90'])
    })
    expect(await screen.findByRole('img', { name: /Sales trend over 90 days/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '30 days' }))

    await waitFor(() => {
      expect(router.state.location.search).toBe('')
    })
    await waitFor(() => {
      expect(requestedPeriods).toEqual(['30', '7', '90'])
    })
    expect(await screen.findByRole('img', { name: /Sales trend over 30 days/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '30 days' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows a loading skeleton, recovers after an error, and renders empty dashboard states', async () => {
    const user = userEvent.setup()
    let attempts = 0

    server.use(
      http.get('/api/v1/admin/dashboard', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'Dashboard metrics are temporarily unavailable.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json({ data: zeroDashboard(30) })
      }),
    )

    signInAs(adminUser)
    renderApp('/admin/dashboard')

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByText('Loading dashboard…')).toBeInTheDocument()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load the dashboard')
    expect(alert).toHaveTextContent('Dashboard metrics are temporarily unavailable.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('No sales were recorded in this period.')).toBeInTheDocument()
    expect(attempts).toBe(2)
    expect(within(statCard('Revenue')).getByText('$0')).toBeInTheDocument()
    expect(within(statCard('Orders')).getByText('0')).toBeInTheDocument()
    expect(
      within(statCard('Pending orders')).getByText('Nothing waiting right now'),
    ).toBeInTheDocument()
    expect(within(statCard('Low stock')).getByText('0')).toBeInTheDocument()
    expect(within(statCard('Customers')).getByText('0')).toBeInTheDocument()

    expect(
      within(region('Top products')).getByText('No products were sold in this period.'),
    ).toBeInTheDocument()
    expect(
      within(region('Low stock')).getByText('Stock levels look healthy. Nothing needs restocking.'),
    ).toBeInTheDocument()
    expect(
      within(region('Recent orders')).getByText('No orders have been placed yet.'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: /Sales trend over 30 days: \$0 from 0 orders/ }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Loading dashboard…')).toBeNull()
  })
})
