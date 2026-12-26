import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { ProductImage } from '../../lib/types'
import { adminUser, ariaDeskLamp, categoriesFixture, productsFixture } from '../../test/fixtures'
import { fieldByLabel, getMain, typeInto } from '../../test/helpers'
import { renderApp } from '../../test/render'
import { mockState, server, setMockProducts, signInAs } from '../../test/server'

function productsPayload(items = productsFixture) {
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

function productImages(count: number): ProductImage[] {
  return Array.from({ length: count }, (_, index) => ({
    id: 10 + index,
    url: `/storage/products/mock-${10 + index}.png`,
    alt_text: `Gallery photo ${index + 1}`,
    sort_order: index,
  }))
}

function rowFor(name: string): HTMLElement {
  const link = within(getMain()).getByRole('link', { name })
  const row = link.closest('tr')

  if (!(row instanceof HTMLElement)) {
    throw new Error(`Could not find the table row for ${name}`)
  }

  return row
}

describe('ProductsPage', () => {
  it('renders the catalog table with inventory and status badges', async () => {
    signInAs(adminUser)
    renderApp('/admin/products')

    expect(await screen.findByRole('heading', { level: 1, name: 'Products' })).toBeInTheDocument()
    expect(document.title).toBe('Products — Veyra')

    expect(await screen.findByText('Showing 1–6 of 6 products')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add product' })).toHaveAttribute(
      'href',
      '/admin/products/new',
    )

    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(6)

    const ariaRow = rowFor('Aria Desk Lamp')
    expect(within(ariaRow).getByText('SKU VY-LGT-001')).toBeInTheDocument()
    expect(within(ariaRow).getByText('Lighting')).toBeInTheDocument()
    expect(within(ariaRow).getByText('$129')).toBeInTheDocument()
    expect(within(ariaRow).getByText('$159')).toBeInTheDocument()
    expect(within(ariaRow).getByText('12 in stock')).toBeInTheDocument()
    expect(within(ariaRow).getByText('In stock')).toBeInTheDocument()
    expect(within(ariaRow).getByText('Active')).toBeInTheDocument()
    expect(within(ariaRow).getByText('Featured')).toBeInTheDocument()
    expect(within(ariaRow).getByRole('link', { name: 'Edit Aria Desk Lamp' })).toHaveAttribute(
      'href',
      '/admin/products/1/edit',
    )
    expect(
      within(ariaRow).getByRole('button', { name: 'Delete Aria Desk Lamp' }),
    ).toBeInTheDocument()

    const cushionRow = rowFor('Woven Floor Cushion')
    expect(within(cushionRow).getByText('Out of stock')).toBeInTheDocument()
    expect(within(cushionRow).getByText('0 in stock')).toBeInTheDocument()
    expect(within(cushionRow).queryByText('Featured')).toBeNull()

    const throwRow = rowFor('Linen Throw')
    expect(within(throwRow).getByText('Low stock')).toBeInTheDocument()
    expect(within(throwRow).getByText('3 in stock')).toBeInTheDocument()
  })

  it('syncs filters with the URL, resets the page, and clears them', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router } = renderApp('/admin/products')

    await screen.findByText('Showing 1–6 of 6 products')

    await user.selectOptions(screen.getByLabelText('Category'), '2')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?category_id=2')
    })
    expect(await screen.findByText('Showing 1–2 of 2 products')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Aria Desk Lamp' })).toBeNull()
    expect(rowFor('Linen Throw')).toBeInTheDocument()
    expect(rowFor('Woven Floor Cushion')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Stock'), 'out')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?category_id=2&stock=out')
    })
    expect(await screen.findByText('Showing 1–1 of 1 product')).toBeInTheDocument()
    expect(rowFor('Woven Floor Cushion')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Sort by'), 'name_desc')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?category_id=2&stock=out&sort=name_desc')
    })

    await user.selectOptions(screen.getByLabelText('Status'), 'inactive')
    await waitFor(() => {
      expect(router.state.location.search).toBe(
        '?category_id=2&status=inactive&stock=out&sort=name_desc',
      )
    })
    expect(
      await screen.findByRole('heading', { name: 'No products match these filters' }),
    ).toBeInTheDocument()

    const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' })
    await user.click(clearButtons[0] as HTMLElement)

    await waitFor(() => {
      expect(router.state.location.search).toBe('')
    })
    expect(await screen.findByText('Showing 1–6 of 6 products')).toBeInTheDocument()
    expect(screen.queryByText('Filters active')).toBeNull()
  })

  it('debounces search, queries by name or SKU, and shows empty search results', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router } = renderApp('/admin/products?page=2&per_page=2')

    await screen.findByText('Showing 3–4 of 6 products')

    await typeInto(user, 'Search products', 'vy-kit')

    await waitFor(() => {
      expect(router.state.location.search).toBe('?search=vy-kit&per_page=2')
    })
    expect(await screen.findByText('Showing 1–1 of 1 product')).toBeInTheDocument()
    expect(rowFor('Terra Stoneware Mug')).toBeInTheDocument()
    expect(screen.getByText('Filters active')).toBeInTheDocument()

    await typeInto(user, 'Search products', 'no-such-product')

    await waitFor(() => {
      expect(router.state.location.search).toBe('?search=no-such-product&per_page=2')
    })
    expect(
      await screen.findByRole('heading', { name: 'No products match these filters' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('paginates products and handles a page past the end', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router, unmount } = renderApp('/admin/products?page=2&per_page=2')

    expect(await screen.findByText('Showing 3–4 of 6 products')).toBeInTheDocument()
    const pagination = screen.getByRole('navigation', { name: 'Admin product pages' })
    expect(within(pagination).getByRole('button', { name: 'Page 2' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    await user.click(within(pagination).getByRole('button', { name: 'Next page' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=3&per_page=2')
    })
    expect(await screen.findByText('Showing 5–6 of 6 products')).toBeInTheDocument()
    expect(rowFor('Aria Desk Lamp')).toBeInTheDocument()

    unmount()

    const pastEnd = renderApp('/admin/products?page=5&per_page=2')
    expect(
      await screen.findByRole('heading', { name: 'No products on this page' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back to page 1' }))
    await waitFor(() => {
      expect(pastEnd.router.state.location.search).toBe('?per_page=2')
    })
    expect(await screen.findByText('Showing 1–2 of 6 products')).toBeInTheDocument()
  })

  it('shows loading, error recovery, and an empty catalog state', async () => {
    const user = userEvent.setup()
    let attempts = 0

    server.use(
      http.get('/api/v1/admin/products', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'Catalog service is offline.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json(productsPayload())
      }),
    )

    signInAs(adminUser)
    const { unmount } = renderApp('/admin/products')

    expect(await screen.findByRole('heading', { level: 1, name: 'Products' })).toBeInTheDocument()
    expect(screen.getByText('Loading products…')).toBeInTheDocument()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load products')
    expect(alert).toHaveTextContent('Catalog service is offline.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Showing 1–6 of 6 products')).toBeInTheDocument()
    expect(attempts).toBe(2)

    unmount()
    server.resetHandlers()

    setMockProducts([])
    renderApp('/admin/products')
    expect(await screen.findByRole('heading', { name: 'No products yet' })).toBeInTheDocument()
    expect(screen.getByText('Showing 0–0 of 0 products')).toBeInTheDocument()
    const addLinks = screen.getAllByRole('link', { name: 'Add product' })
    expect(addLinks.some((link) => link.getAttribute('href') === '/admin/products/new')).toBe(true)
  })

  it('shows a category filter warning with retry when category options fail to load', async () => {
    const user = userEvent.setup()
    let attempts = 0

    server.use(
      http.get('/api/v1/admin/categories', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'Category options are unavailable.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json({
          data: categoriesFixture,
          links: { first: null, last: null, prev: null, next: null },
          meta: {
            current_page: 1,
            from: 1,
            last_page: 1,
            per_page: 100,
            to: categoriesFixture.length,
            total: categoriesFixture.length,
          },
        })
      }),
    )

    signInAs(adminUser)
    renderApp('/admin/products')

    expect(
      await screen.findByText(
        'Categories could not be loaded, so the category filter is unavailable.',
      ),
    ).toBeInTheDocument()
    expect(await screen.findByText('Showing 1–6 of 6 products')).toBeInTheDocument()

    const tryAgain = screen.getByRole('button', { name: 'Try again' })
    await user.click(tryAgain)

    await waitFor(() => {
      expect(attempts).toBe(2)
    })
    expect(await screen.findByRole('option', { name: 'Lighting' })).toBeInTheDocument()
    expect(
      screen.queryByText('Categories could not be loaded, so the category filter is unavailable.'),
    ).toBeNull()
  })

  it('deletes a product after confirmation and reports deletion errors in the dialog', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    renderApp('/admin/products')

    await screen.findByText('Showing 1–6 of 6 products')

    await user.click(screen.getByRole('button', { name: 'Delete Aria Desk Lamp' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete this product?' })
    expect(dialog).toHaveTextContent(
      '"Aria Desk Lamp" will be removed from the catalog along with its images. This cannot be undone.',
    )

    await user.click(within(dialog).getByRole('button', { name: 'Delete product' }))

    expect(await screen.findByText('Product deleted')).toBeInTheDocument()
    expect(
      screen.getByText('"Aria Desk Lamp" has been removed from the catalog.'),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(await screen.findByText('Showing 1–5 of 5 products')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Aria Desk Lamp' })).toBeNull()
    expect(mockState.products.some((product) => product.id === 1)).toBe(false)

    server.use(
      http.delete('/api/v1/admin/products/:product', () =>
        HttpResponse.json(
          { message: 'This product is referenced by an open order.', code: 'conflict' },
          { status: 409 },
        ),
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Delete Linen Throw' }))
    const errorDialog = await screen.findByRole('dialog', { name: 'Delete this product?' })
    await user.click(within(errorDialog).getByRole('button', { name: 'Delete product' }))

    expect(
      await within(errorDialog).findByText('This product is referenced by an open order.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Delete this product?' })).toBeInTheDocument()

    await user.click(within(errorDialog).getByRole('button', { name: 'Keep product' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(mockState.products.some((product) => product.id === 4)).toBe(true)
  })
})

describe('ProductFormPage', () => {
  it('validates required fields on a new product and creates it with normalized values', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router } = renderApp('/admin/products/new')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'New product' }),
    ).toBeInTheDocument()
    expect(document.title).toBe('New product — Veyra')
    expect(screen.getByRole('link', { name: 'Back to products' })).toHaveAttribute(
      'href',
      '/admin/products',
    )
    await screen.findByRole('option', { name: 'Lighting' })
    expect(
      await screen.findByText('Save the product first, then upload images from this page.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Product images' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Create product' }))

    expect(await screen.findByText('Enter a product name.')).toBeInTheDocument()
    expect(screen.getByText('Enter a SKU.')).toBeInTheDocument()
    expect(screen.getByText('Enter a product description.')).toBeInTheDocument()
    expect(screen.getAllByText('Enter a price.').length).toBeGreaterThan(0)
    expect(screen.getByText('Enter a stock quantity.')).toBeInTheDocument()
    expect(screen.getByText('Choose a category.')).toBeInTheDocument()
    expect(mockState.products).toHaveLength(6)
    expect(router.state.location.pathname).toBe('/admin/products/new')

    await typeInto(user, 'Product name', 'Stoneware Vase')
    await typeInto(user, 'SKU', 'vy-new-001')
    await typeInto(user, 'Description', 'A hand-thrown vase with a matte glaze.')
    await typeInto(user, 'Price ($)', '49.5')
    await typeInto(user, 'Compare-at price ($)', '60')
    await typeInto(user, 'Stock quantity', '7')
    await user.selectOptions(screen.getByLabelText(/^Category/), '4')
    await user.click(screen.getByRole('switch', { name: 'Featured' }))

    await typeInto(user, 'Price ($)', '0')
    await user.click(screen.getByRole('button', { name: 'Create product' }))
    expect((await screen.findAllByText('Price must be at least $0.01.')).length).toBeGreaterThan(0)
    expect(mockState.products).toHaveLength(6)

    await typeInto(user, 'Price ($)', '49.5')
    await typeInto(user, 'Compare-at price ($)', '40')
    await user.click(screen.getByRole('button', { name: 'Create product' }))
    expect(
      await screen.findByText('The compare-at price must be greater than or equal to the price.'),
    ).toBeInTheDocument()
    expect(mockState.products).toHaveLength(6)

    await typeInto(user, 'Compare-at price ($)', '60')
    await user.click(screen.getByRole('button', { name: 'Create product' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit product' }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/admin/products/7/edit')
    })
    expect(router.state.location.search).toBe('')
    expect(document.title).toBe('Edit product — Veyra')
    expect(await screen.findByText('Product created')).toBeInTheDocument()
    expect(screen.getByText('"Stoneware Vase" has been added to the catalog.')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Product images' })).toBeInTheDocument()
    expect(screen.getByText('0 of 5 used')).toBeInTheDocument()

    const created = mockState.products.find((product) => product.id === 7)
    expect(created).toMatchObject({
      name: 'Stoneware Vase',
      sku: 'VY-NEW-001',
      description: 'A hand-thrown vase with a matte glaze.',
      price_cents: 4950,
      compare_at_price_cents: 6000,
      stock_quantity: 7,
      is_active: true,
      is_featured: true,
      category: { id: 4, name: 'Lighting', slug: 'lighting' },
    })

    expect(fieldByLabel('Product name')).toHaveValue('Stoneware Vase')
    expect(fieldByLabel('Price ($)')).toHaveValue('49.50')
    expect(screen.getByRole('switch', { name: 'Active' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('switch', { name: 'Featured' })).toHaveAttribute('aria-checked', 'true')
  })

  it('maps 422 field errors, unmapped validation errors, and generic save failures', async () => {
    const user = userEvent.setup()
    let mode: 'mapped' | 'server' = 'mapped'

    server.use(
      http.post('/api/v1/admin/products', () => {
        if (mode === 'mapped') {
          return HttpResponse.json(
            {
              message: 'The given data was invalid.',
              code: 'validation_failed',
              errors: {
                sku: ['The sku has already been taken.'],
                price_cents: ['The price cents field must be at least 1.'],
                stock_quantity: ['The stock quantity field must be at most 1000000.'],
                gallery: ['The gallery cannot accept more files.'],
              },
            },
            { status: 422 },
          )
        }

        return HttpResponse.json(
          { message: 'Catalog storage is unavailable.', code: 'server_error' },
          { status: 500 },
        )
      }),
    )

    signInAs(adminUser)
    renderApp('/admin/products/new')
    await screen.findByRole('option', { name: 'Lighting' })

    await typeInto(user, 'Product name', 'Oak Side Table')
    await typeInto(user, 'SKU', 'vy-tbl-001')
    await typeInto(user, 'Description', 'A small solid oak table.')
    await typeInto(user, 'Price ($)', '120')
    await typeInto(user, 'Stock quantity', '4')
    await user.selectOptions(screen.getByLabelText(/^Category/), '2')
    await user.click(screen.getByRole('button', { name: 'Create product' }))

    expect(await screen.findByText('The sku has already been taken.')).toBeInTheDocument()
    expect(screen.getByText('The price cents field must be at least 1.')).toBeInTheDocument()
    expect(
      screen.getByText('The stock quantity field must be at most 1000000.'),
    ).toBeInTheDocument()
    const formAlert = screen.getByText('We could not save this product').closest('[role="alert"]')
    expect(formAlert).toHaveTextContent('The gallery cannot accept more files.')
    expect(fieldByLabel('SKU')).toHaveAttribute('aria-invalid', 'true')
    expect(mockState.products).toHaveLength(6)
    expect(screen.getByRole('heading', { level: 1, name: 'New product' })).toBeInTheDocument()

    mode = 'server'
    await user.click(screen.getByRole('button', { name: 'Create product' }))
    expect(await screen.findByText('Catalog storage is unavailable.')).toBeInTheDocument()
    expect(screen.getByText('We could not save this product')).toBeInTheDocument()
    expect(mockState.products).toHaveLength(6)
  })

  it('loads an existing product, validates edits, and saves changes', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    renderApp('/admin/products/1/edit')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit product' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Update the details, pricing, stock, and images for Aria Desk Lamp.'),
    ).toBeInTheDocument()

    expect(fieldByLabel('Product name')).toHaveValue('Aria Desk Lamp')
    expect(fieldByLabel('SKU')).toHaveValue('VY-LGT-001')
    expect(fieldByLabel('Price ($)')).toHaveValue('129')
    expect(fieldByLabel('Compare-at price ($)')).toHaveValue('159')
    expect(fieldByLabel('Stock quantity')).toHaveValue('12')
    expect(screen.getByLabelText(/^Category/)).toHaveValue('4')
    expect(screen.getByRole('switch', { name: 'Active' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('switch', { name: 'Featured' })).toHaveAttribute('aria-checked', 'true')

    await typeInto(user, 'Product name', 'Aria Desk Lamp II')
    await typeInto(user, 'Price ($)', '139.99')
    await typeInto(user, 'Compare-at price ($)', '')
    await user.click(screen.getByRole('switch', { name: 'Active' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Product updated')).toBeInTheDocument()
    expect(screen.getByText('Changes to "Aria Desk Lamp II" have been saved.')).toBeInTheDocument()
    await waitFor(() => {
      expect(mockState.products[0]?.name).toBe('Aria Desk Lamp II')
    })
    expect(mockState.products[0]).toMatchObject({
      price_cents: 13_999,
      compare_at_price_cents: null,
      is_active: false,
      is_featured: true,
    })
    expect(
      screen.getByText('Update the details, pricing, stock, and images for Aria Desk Lamp II.'),
    ).toBeInTheDocument()
  })

  it('shows not-found, forbidden, error, and category failure states for the edit form', async () => {
    signInAs(adminUser)
    const notFound = renderApp('/admin/products/999/edit')

    expect(
      await screen.findByRole('heading', { name: 'We could not find that product' }),
    ).toBeInTheDocument()
    expect(
      screen
        .getAllByRole('link', { name: 'Back to products' })
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/admin/products', '/admin/products'])
    notFound.unmount()

    server.use(
      http.get('/api/v1/admin/products/1', () =>
        HttpResponse.json(
          { message: 'This action is unauthorized.', code: 'forbidden' },
          { status: 403 },
        ),
      ),
    )

    renderApp('/admin/products/1/edit')
    expect(
      await screen.findByRole('heading', {
        name: 'You do not have permission to edit this product',
      }),
    ).toBeInTheDocument()

    cleanup()
    server.resetHandlers()
    signInAs(adminUser)
    let productAttempts = 0

    server.use(
      http.get('/api/v1/admin/products/2', () => {
        productAttempts += 1

        if (productAttempts === 1) {
          return HttpResponse.json(
            { message: 'Product lookup timed out.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json({
          data: productsFixture[1],
        })
      }),
    )

    renderApp('/admin/products/2/edit')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load this product')
    expect(alert).toHaveTextContent('Product lookup timed out.')

    await userEvent.setup().click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit product' }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(fieldByLabel('Product name')).toHaveValue('Folio Leather Notebook')
    })
    expect(productAttempts).toBe(2)

    cleanup()
    server.resetHandlers()
    signInAs(adminUser)
    server.use(
      http.get('/api/v1/admin/categories', () =>
        HttpResponse.json(
          { message: 'Categories are temporarily unavailable.', code: 'server_error' },
          { status: 503 },
        ),
      ),
    )

    renderApp('/admin/products/new')
    const categoryAlert = await screen.findByRole('alert')
    expect(categoryAlert).toHaveTextContent('We could not load categories')
    expect(categoryAlert).toHaveTextContent('Categories are temporarily unavailable.')
  })
})

describe('ProductImagesManager', () => {
  it('enforces client-side image type and size validation before uploading', async () => {
    const user = userEvent.setup({ applyAccept: false })
    signInAs(adminUser)
    renderApp('/admin/products/1/edit')

    await screen.findByRole('heading', { name: 'Product images' })
    expect(screen.getByText('0 of 5 used')).toBeInTheDocument()
    expect(screen.getByText('No images yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload image' })).toBeDisabled()

    await user.upload(
      fieldByLabel('Image file'),
      new File(['hello'], 'notes.txt', { type: 'text/plain' }),
    )
    expect(await screen.findByText('Choose a JPEG, PNG, or WebP image.')).toBeInTheDocument()

    const largeFile = new File(['x'], 'huge.png', { type: 'image/png' })
    Object.defineProperty(largeFile, 'size', { value: 2 * 1024 * 1024 + 1 })
    await user.upload(fieldByLabel('Image file'), largeFile)
    expect(await screen.findByText('Image must be 2 MB or smaller.')).toBeInTheDocument()
    expect(mockState.products[0]?.images).toHaveLength(0)

    const validFile = new File(['png-bytes'], 'lamp.png', { type: 'image/png' })
    await user.upload(fieldByLabel('Image file'), validFile)

    expect(await screen.findByText('lamp.png')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload image' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear' }))
    await waitFor(() => {
      expect(screen.queryByText('lamp.png')).toBeNull()
    })
    expect(screen.getByRole('button', { name: 'Upload image' })).toBeDisabled()
  })

  it('uploads an image with alt text, maps server errors, and reports limit conflicts', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    renderApp('/admin/products/1/edit')

    await screen.findByRole('heading', { name: 'Product images' })
    const validFile = new File(['png-bytes'], 'lamp.png', { type: 'image/png' })

    server.use(
      http.post('/api/v1/admin/products/:product/images', () =>
        HttpResponse.json(
          {
            message: 'The given data was invalid.',
            code: 'validation_failed',
            errors: {
              image: ['The image field must be a file of type: jpeg, png, webp.'],
              alt_text: ['The alt text field must not be greater than 150 characters.'],
            },
          },
          { status: 422 },
        ),
      ),
    )

    await user.upload(fieldByLabel('Image file'), validFile)
    await typeInto(user, 'Alt text (optional)', 'Warm lamp on a walnut desk')
    await user.click(screen.getByRole('button', { name: 'Upload image' }))

    expect(
      await screen.findByText('The image field must be a file of type: jpeg, png, webp.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('The alt text field must not be greater than 150 characters.'),
    ).toBeInTheDocument()
    expect(screen.getByText('lamp.png')).toBeInTheDocument()
    expect(mockState.products[0]?.images).toHaveLength(0)

    server.resetHandlers()
    signInAs(adminUser)
    server.use(
      http.post('/api/v1/admin/products/:product/images', () =>
        HttpResponse.json(
          { message: 'A product may have at most 5 images.', code: 'image_limit_reached' },
          { status: 409 },
        ),
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Upload image' }))
    expect(await screen.findByText('A product may have at most 5 images.')).toBeInTheDocument()
    expect(screen.getByText('lamp.png')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Upload image' })).toBeEnabled()
    })

    server.resetHandlers()
    signInAs(adminUser)
    // Vitest's fetch layer cannot parse multipart bodies containing jsdom
    // Blobs, so the success case captures the outgoing payload and records the
    // created image directly in the mock state.
    let uploadedContentType: string | null = null
    let uploadedBody = ''
    server.use(
      http.post('/api/v1/admin/products/:product/images', async ({ request }) => {
        uploadedContentType = request.headers.get('content-type')
        try {
          uploadedBody = await request.text()
        } catch {
          uploadedBody = ''
        }
        const image = {
          id: 100,
          url: '/storage/products/mock-100.png',
          alt_text: 'Warm lamp on a walnut desk',
          sort_order: 0,
        }
        mockState.products[0]?.images.push(image)
        return HttpResponse.json({ data: image }, { status: 201 })
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Upload image' }))

    expect(await screen.findByText('Image uploaded')).toBeInTheDocument()
    expect(uploadedContentType).toMatch(/^multipart\/form-data; boundary=/)
    expect(uploadedBody).toContain('Warm lamp on a walnut desk')
    expect(uploadedBody).toContain('filename="lamp.png"')
    expect(
      screen.getByText('Added "Warm lamp on a walnut desk" to the product gallery.'),
    ).toBeInTheDocument()

    expect(await screen.findByText('1 of 5 used')).toBeInTheDocument()
    expect(screen.getByText('Image 1')).toBeInTheDocument()
    expect(screen.getAllByText('Warm lamp on a walnut desk').length).toBeGreaterThan(0)
    expect(mockState.products[0]?.images).toHaveLength(1)
    expect(mockState.products[0]?.images[0]).toMatchObject({
      alt_text: 'Warm lamp on a walnut desk',
      sort_order: 0,
    })
    expect(screen.queryByText('Gallery photo 1')).toBeNull()
    await waitFor(() => {
      expect(screen.queryByText('lamp.png')).toBeNull()
    })
  })

  it('shows the image limit state and deletes an image after confirmation', async () => {
    const user = userEvent.setup()
    setMockProducts([{ ...ariaDeskLamp, images: productImages(5) }])
    signInAs(adminUser)
    renderApp('/admin/products/1/edit')

    await screen.findByRole('heading', { name: 'Product images' })
    expect(screen.getByText('5 of 5 used')).toBeInTheDocument()
    expect(
      screen.getByText(
        'This product has the maximum of 5 images. Delete an image to upload a replacement.',
      ),
    ).toBeInTheDocument()
    expect(fieldByLabel('Image file')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Upload image' })).toBeDisabled()
    expect(screen.getByText('Cover')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Delete image/ })).toHaveLength(5)

    await user.click(screen.getByRole('button', { name: 'Delete image 1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete this image?' })
    expect(dialog).toHaveTextContent(
      'This removes the image from the product gallery. If it is the cover, the next image becomes the cover.',
    )

    await user.click(within(dialog).getByRole('button', { name: 'Delete image' }))

    expect(await screen.findByText('Image deleted')).toBeInTheDocument()
    expect(
      screen.getByText('The image has been removed from the product gallery.'),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(await screen.findByText('4 of 5 used')).toBeInTheDocument()
    expect(screen.getByText('Cover')).toBeInTheDocument()
    expect(screen.getByText('Gallery photo 2')).toBeInTheDocument()
    expect(mockState.products[0]?.images.map((image) => image.id)).toEqual([11, 12, 13, 14])
    expect(mockState.products[0]?.images.map((image) => image.sort_order)).toEqual([0, 1, 2, 3])
    expect(fieldByLabel('Image file')).toBeEnabled()
    expect(
      screen.queryByText(
        'This product has the maximum of 5 images. Delete an image to upload a replacement.',
      ),
    ).toBeNull()
  })

  it('shows image deletion errors in the confirmation dialog', async () => {
    const user = userEvent.setup()
    setMockProducts([{ ...ariaDeskLamp, images: productImages(2) }])
    server.use(
      http.delete('/api/v1/admin/products/:product/images/:image', () =>
        HttpResponse.json(
          { message: 'Image storage is unavailable.', code: 'server_error' },
          { status: 500 },
        ),
      ),
    )
    signInAs(adminUser)
    renderApp('/admin/products/1/edit')

    await screen.findByText('2 of 5 used')
    await user.click(screen.getByRole('button', { name: 'Delete image 2' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete this image?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete image' }))

    expect(await within(dialog).findByText('Image storage is unavailable.')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Delete this image?' })).toBeInTheDocument()
    expect(mockState.products[0]?.images).toHaveLength(2)

    await user.click(within(dialog).getByRole('button', { name: 'Keep image' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})
