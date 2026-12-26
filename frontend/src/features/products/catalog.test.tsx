import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { PaginatedResponse, Product } from '../../lib/types'
import { ariaDeskLamp, productsFixture } from '../../test/fixtures'
import { getMain } from '../../test/helpers'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'

function productNames(): string[] {
  return screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent ?? '')
}

function paginatedProducts(
  data: Product[],
  meta: Partial<PaginatedResponse<Product>['meta']> = {},
): PaginatedResponse<Product> {
  return {
    data,
    links: { first: null, last: null, prev: null, next: null },
    meta: {
      current_page: 1,
      from: data.length > 0 ? 1 : null,
      last_page: 1,
      per_page: 12,
      to: data.length,
      total: data.length,
      ...meta,
    },
  }
}

describe('CatalogPage', () => {
  it('hydrates filters from the URL and shows only matching products', async () => {
    renderApp('/products?category=lighting&max_price_cents=15000&sort=price_desc')

    expect(await screen.findByRole('heading', { level: 1, name: 'Lighting' })).toBeInTheDocument()
    expect(await screen.findByText('Showing 1–1 of 1 piece')).toBeInTheDocument()
    expect(productNames()).toEqual(['Aria Desk Lamp'])

    expect(screen.getByLabelText('Category')).toHaveValue('lighting')
    expect(screen.getByLabelText('Sort by')).toHaveValue('price_desc')
    expect(screen.getByLabelText('Max price ($)')).toHaveValue('150')
    expect(screen.getByLabelText('Min price ($)')).toHaveValue('')
    expect(
      screen.getByRole('button', { name: 'Remove filter Category: Lighting' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Remove filter Price: Up to $150' }),
    ).toBeInTheDocument()
  })

  it('removes a filter chip and updates the URL', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/products?category=lighting&sort=price_desc')

    await screen.findByRole('heading', { level: 1, name: 'Lighting' })
    await screen.findByText('Showing 1–1 of 1 piece')

    await user.click(screen.getByRole('button', { name: 'Remove filter Category: Lighting' }))

    await waitFor(() => {
      expect(router.state.location.search).toBe('?sort=price_desc')
    })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'The collection' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Showing 1–6 of 6 pieces')).toBeInTheDocument()
  })

  it('applies category and sort changes to the URL and resets pagination', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/products?sort=price_asc&page=1')

    await screen.findByText('Showing 1–6 of 6 pieces')
    await screen.findByRole('option', { name: 'Home Textiles' })

    await user.selectOptions(screen.getByLabelText('Category'), 'home-textiles')

    await waitFor(() => {
      expect(router.state.location.search).toBe('?category=home-textiles&sort=price_asc')
    })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Home Textiles' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Showing 1–2 of 2 pieces')).toBeInTheDocument()
    expect(productNames()).toEqual(['Woven Floor Cushion', 'Linen Throw'])

    await user.selectOptions(screen.getByLabelText('Sort by'), 'price_desc')

    await waitFor(() => {
      expect(router.state.location.search).toBe('?category=home-textiles&sort=price_desc')
    })
    await waitFor(() => {
      expect(productNames()).toEqual(['Linen Throw', 'Woven Floor Cushion'])
    })
  })

  it('debounces search into the URL and clears it again', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/products')

    await screen.findByText('Showing 1–6 of 6 pieces')

    await user.type(screen.getByLabelText('Search products'), 'mug')

    expect(router.state.location.search).toBe('')

    await waitFor(
      () => {
        expect(router.state.location.search).toBe('?search=mug')
      },
      { timeout: 2000 },
    )

    expect(await screen.findByText('Showing 1–1 of 1 piece')).toBeInTheDocument()
    expect(productNames()).toEqual(['Terra Stoneware Mug'])
    expect(screen.getByRole('button', { name: 'Remove filter Search: “mug”' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear search' }))

    await waitFor(
      () => {
        expect(router.state.location.search).toBe('')
      },
      { timeout: 2000 },
    )
    expect(await screen.findByText('Showing 1–6 of 6 pieces')).toBeInTheDocument()
  })

  it('validates the price range and applies dollars as cents', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/products')

    await screen.findByText('Showing 1–6 of 6 pieces')

    const minInput = screen.getByLabelText('Min price ($)')
    const maxInput = screen.getByLabelText('Max price ($)')
    const applyButton = screen.getByRole('button', { name: 'Apply price range' })

    await user.type(minInput, '100')
    await user.type(maxInput, '50')
    await user.click(applyButton)

    expect(
      screen.getByText('The minimum price cannot be higher than the maximum price.'),
    ).toBeInTheDocument()
    expect(router.state.location.search).toBe('')

    await user.clear(minInput)
    await user.type(minInput, 'not-a-price')
    await user.clear(maxInput)
    await user.click(applyButton)

    expect(
      screen.getByText('Enter prices as positive numbers with up to two decimals.'),
    ).toBeInTheDocument()
    expect(router.state.location.search).toBe('')

    await user.clear(minInput)
    await user.type(minInput, '50')
    await user.type(maxInput, '100')
    await user.click(applyButton)

    await waitFor(() => {
      expect(router.state.location.search).toBe('?min_price_cents=5000&max_price_cents=10000')
    })
    expect(await screen.findByText('Showing 1–2 of 2 pieces')).toBeInTheDocument()
    expect(productNames()).toEqual(['Linen Throw', 'Woven Floor Cushion'])
    expect(
      screen.queryByText('The minimum price cannot be higher than the maximum price.'),
    ).not.toBeInTheDocument()
  })

  it('shows an empty state when nothing matches and clears every filter', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/products?search=zzzz&featured=1')

    expect(await screen.findByText('No pieces match those filters')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove filter Featured only' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear all filters' }))

    await waitFor(() => {
      expect(router.state.location.search).toBe('')
    })
    expect(await screen.findByText('Showing 1–6 of 6 pieces')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/products')
  })

  it('paginates without dropping active filters', async () => {
    const user = userEvent.setup()
    const manyProducts: Product[] = Array.from({ length: 13 }, (_, index) => ({
      ...ariaDeskLamp,
      id: 100 + index,
      name: `Studio Piece ${String(index + 1).padStart(2, '0')}`,
      slug: `studio-piece-${index + 1}`,
      sku: `VY-STU-${String(index + 1).padStart(3, '0')}`,
      is_featured: false,
      discount_percentage: null,
      compare_at_price_cents: null,
    }))

    server.use(
      http.get('/api/v1/products', ({ request }) => {
        const url = new URL(request.url)
        const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10))
        const perPage = 12
        const start = (page - 1) * perPage
        const data = manyProducts.slice(start, start + perPage)

        return HttpResponse.json(
          paginatedProducts(data, {
            current_page: page,
            last_page: Math.ceil(manyProducts.length / perPage),
            per_page: perPage,
            total: manyProducts.length,
            from: data.length > 0 ? start + 1 : null,
            to: data.length > 0 ? start + data.length : null,
          }),
        )
      }),
    )

    const { router } = renderApp('/products?category=lighting')

    expect(await screen.findByText('Showing 1–12 of 13 pieces')).toBeInTheDocument()
    expect(productNames()).toHaveLength(12)

    const main = getMain()
    await user.click(within(main).getByRole('button', { name: 'Next page' }))

    await waitFor(() => {
      expect(router.state.location.search).toBe('?category=lighting&page=2')
    })
    expect(await screen.findByText('Showing 13–13 of 13 pieces')).toBeInTheDocument()
    expect(productNames()).toEqual(['Studio Piece 13'])

    await user.click(within(main).getByRole('button', { name: 'Page 1' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?category=lighting')
    })
    expect(await screen.findByText('Showing 1–12 of 13 pieces')).toBeInTheDocument()
  })

  it('recovers from a failed load when the customer retries', async () => {
    const user = userEvent.setup()
    let attempts = 0

    server.use(
      http.get('/api/v1/products', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'Products are unavailable.', code: 'server_error' },
            { status: 500 },
          )
        }

        return HttpResponse.json(paginatedProducts(productsFixture.slice(0, 2), { total: 2 }))
      }),
    )

    renderApp('/products')

    expect(await screen.findByText('We could not load the collection')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('We could not load the collection')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Showing 1–2 of 2 pieces')).toBeInTheDocument()
    expect(productNames()).toEqual(['Aria Desk Lamp', 'Folio Leather Notebook'])
    expect(attempts).toBe(2)
  })
})
