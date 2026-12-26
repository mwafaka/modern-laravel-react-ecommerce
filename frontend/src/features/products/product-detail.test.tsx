import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { buildDemoCart } from '../../test/fixtures'
import { getMain, typeInto } from '../../test/helpers'
import { renderApp } from '../../test/render'
import { server, setMockCart, signInAs } from '../../test/server'

describe('ProductDetailPage', () => {
  it('renders product information, pricing, stock, and perks', async () => {
    renderApp('/products/aria-desk-lamp')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Aria Desk Lamp' }),
    ).toBeInTheDocument()
    expect(document.title).toBe('Aria Desk Lamp — Veyra')

    const main = getMain()
    expect(within(main).getByText('$129')).toBeInTheDocument()
    expect(within(main).getByText('$159')).toBeInTheDocument()
    expect(within(main).getByText('Save 19%')).toBeInTheDocument()
    expect(within(main).getAllByText(/SKU VY-LGT-001/).length).toBeGreaterThan(0)
    expect(within(main).getByText(/warm, low-glare desk lamp/i)).toBeInTheDocument()
    expect(within(main).getByText('In stock')).toBeInTheDocument()
    expect(within(main).getByText('12 in stock')).toBeInTheDocument()
    expect(within(main).getByText(/studio favourite/i)).toBeInTheDocument()
    expect(within(main).getByText('Cash on delivery — pay when it arrives')).toBeInTheDocument()

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(breadcrumb).getByRole('link', { name: 'Lighting' })).toHaveAttribute(
      'href',
      '/products?category=lighting',
    )
    expect(within(breadcrumb).getByText('Aria Desk Lamp')).toHaveAttribute('aria-current', 'page')
  })

  it('sends guests to sign in, then returns them to the product to add it to their bag', async () => {
    const user = userEvent.setup()
    setMockCart(buildDemoCart())
    const { router } = renderApp('/products/aria-desk-lamp')

    await screen.findByRole('heading', { level: 1, name: 'Aria Desk Lamp' })
    expect(screen.getByText(/you will be asked to sign in first/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add to bag' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in to Veyra' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toBe('?redirect=%2Fproducts%2Faria-desk-lamp')
    expect(within(getMain()).getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register?redirect=%2Fproducts%2Faria-desk-lamp',
    )

    await typeInto(user, 'Email address', 'customer@veyra.test')
    await typeInto(user, 'Password', 'password')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Aria Desk Lamp' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/products/aria-desk-lamp')
    expect(await screen.findByRole('link', { name: 'Shopping bag, 3 items' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add to bag' }))

    expect(await screen.findByRole('link', { name: 'Shopping bag, 4 items' })).toBeInTheDocument()
    expect(await screen.findByText(/is in your bag\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View your bag' })).toHaveAttribute('href', '/cart')
  })

  it('caps quantity at available stock and adds the chosen quantity to the bag', async () => {
    const user = userEvent.setup()
    signInAs()
    const { router } = renderApp('/products/linen-throw')

    await screen.findByRole('heading', { level: 1, name: 'Linen Throw' })
    expect(screen.getByText('Only 3 left')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Increase quantity' }))
    await user.click(screen.getByRole('button', { name: 'Increase quantity' }))

    expect(screen.getByLabelText('Quantity')).toHaveValue(3)
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Add to bag' }))

    expect(await screen.findByRole('link', { name: 'Shopping bag, 3 items' })).toBeInTheDocument()
    expect(await screen.findByText(/3 × Linen Throw is in your bag\./)).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'View your bag' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/cart')
    })
    expect(await screen.findByRole('heading', { level: 1, name: 'Your bag' })).toBeInTheDocument()
  })

  it('shows the server message when stock changes while adding to the bag', async () => {
    const user = userEvent.setup()
    signInAs()

    server.use(
      http.post('/api/v1/cart/items', () =>
        HttpResponse.json(
          {
            message: 'Only 2 units of "Aria Desk Lamp" are available.',
            code: 'insufficient_stock',
            errors: { quantity: ['Only 2 units of "Aria Desk Lamp" are available.'] },
          },
          { status: 409 },
        ),
      ),
    )

    const { router } = renderApp('/products/aria-desk-lamp')
    await screen.findByRole('heading', { level: 1, name: 'Aria Desk Lamp' })

    await user.click(screen.getByRole('button', { name: 'Add to bag' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not add to bag')
    expect(alert).toHaveTextContent('Only 2 units of "Aria Desk Lamp" are available.')
    expect(router.state.location.pathname).toBe('/products/aria-desk-lamp')
    expect(
      screen.queryByRole('link', { name: /shopping bag, \d+ items?/i }),
    ).not.toBeInTheDocument()
  })

  it('disables purchasing for an out-of-stock piece', async () => {
    signInAs()
    renderApp('/products/woven-floor-cushion')

    await screen.findByRole('heading', { level: 1, name: 'Woven Floor Cushion' })

    const main = getMain()
    expect(within(main).getByText('Out of stock', { selector: 'span' })).toBeInTheDocument()
    expect(within(main).getByRole('button', { name: 'Out of stock' })).toBeDisabled()
    expect(within(main).queryByRole('button', { name: 'Add to bag' })).not.toBeInTheDocument()
    expect(within(main).getByText(/check back soon/i)).toBeInTheDocument()
  })

  it('shows a friendly not-found state for unknown products', async () => {
    renderApp('/products/retired-piece')

    expect(
      await screen.findByRole('heading', { level: 2, name: 'This piece is no longer available' }),
    ).toBeInTheDocument()
    expect(within(getMain()).getByRole('link', { name: 'Browse the collection' })).toHaveAttribute(
      'href',
      '/products',
    )
  })

  it('shows an error state with retry when the product fails to load', async () => {
    const user = userEvent.setup()
    let attempts = 0

    server.use(
      http.get('/api/v1/products/:slug', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'The product service is having a moment.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json({
          data: {
            id: 1,
            name: 'Aria Desk Lamp',
            slug: 'aria-desk-lamp',
            sku: 'VY-LGT-001',
            description: 'A warm lamp.',
            price_cents: 12_900,
            compare_at_price_cents: null,
            discount_percentage: null,
            currency: 'USD',
            stock_quantity: 12,
            in_stock: true,
            is_active: true,
            is_featured: false,
            category: { id: 4, name: 'Lighting', slug: 'lighting' },
            images: [],
            primary_image_url: null,
            created_at: '2026-02-01T10:00:00.000Z',
            updated_at: '2026-02-01T10:00:00.000Z',
          },
        })
      }),
    )

    renderApp('/products/aria-desk-lamp')

    expect(await screen.findByText('We could not load this product')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('The product service is having a moment.')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Aria Desk Lamp' }),
    ).toBeInTheDocument()
    expect(attempts).toBe(2)
  })
})
