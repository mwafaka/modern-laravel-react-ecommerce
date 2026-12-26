import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { Category } from '../../lib/types'
import { adminUser, categoriesFixture } from '../../test/fixtures'
import { fieldByLabel, getMain, typeInto } from '../../test/helpers'
import { renderApp } from '../../test/render'
import { mockState, server, setMockCategories, signInAs } from '../../test/server'

function categoriesPayload(items = categoriesFixture) {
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

function categoryRow(name: string): HTMLElement {
  const label = within(getMain()).getByText(name, { selector: 'p' })
  const row = label.closest('tr')

  if (!(row instanceof HTMLElement)) {
    throw new Error(`Could not find the category row for ${name}`)
  }

  return row
}

const bedroomCategory: Category = {
  id: 6,
  name: 'Bedroom',
  slug: 'bedroom',
  description: 'Soft layers for restful nights.',
  products_count: 0,
  created_at: '2026-02-10T09:00:00.000Z',
  updated_at: '2026-02-10T09:00:00.000Z',
}

describe('CategoriesPage', () => {
  it('renders categories with product counts, slugs, and actions', async () => {
    signInAs(adminUser)
    renderApp('/admin/categories')

    expect(await screen.findByRole('heading', { level: 1, name: 'Categories' })).toBeInTheDocument()
    expect(document.title).toBe('Categories — Veyra')
    expect(await screen.findByText('Showing 1–5 of 5 categories')).toBeInTheDocument()

    expect(screen.getByRole('button', { name: 'Add category' })).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Product categories' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(5)
    expect(rows.map((row) => within(row).getByText(/^\//).textContent)).toEqual([
      '/accessories',
      '/home-textiles',
      '/kitchen-dining',
      '/lighting',
      '/workspace',
    ])

    const accessories = categoryRow('Accessories')
    expect(within(accessories).getByText('/accessories')).toBeInTheDocument()
    expect(
      within(accessories).getByText('Small useful things for carrying and keeping.'),
    ).toBeInTheDocument()
    expect(within(accessories).getByText('1')).toBeInTheDocument()
    expect(within(accessories).getByText('1 product')).toBeInTheDocument()
    expect(within(accessories).getByText('Jan 10, 2026')).toBeInTheDocument()
    expect(
      within(accessories).getByRole('button', { name: 'Edit Accessories' }),
    ).toBeInTheDocument()
    expect(
      within(accessories).getByRole('button', { name: 'Delete Accessories' }),
    ).toBeInTheDocument()

    const homeTextiles = categoryRow('Home Textiles')
    expect(within(homeTextiles).getByText('2 products')).toBeInTheDocument()
    expect(within(homeTextiles).getByText('Soft layers for slower evenings.')).toBeInTheDocument()
  })

  it('syncs search and sort filters with the URL, resets the page, and clears search', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router } = renderApp('/admin/categories?page=2&per_page=2')

    expect(await screen.findByText('Showing 3–4 of 5 categories')).toBeInTheDocument()
    expect(categoryRow('Kitchen & Dining')).toBeInTheDocument()
    expect(categoryRow('Lighting')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Sort by'), 'name_desc')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?sort=name_desc&per_page=2')
    })
    expect(await screen.findByText('Showing 1–2 of 5 categories')).toBeInTheDocument()
    expect(categoryRow('Workspace')).toBeInTheDocument()
    expect(categoryRow('Lighting')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Sort by'), 'newest')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?sort=newest&per_page=2')
    })
    expect(categoryRow('Workspace')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Sort by'), 'name_asc')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?per_page=2')
    })
    expect(await screen.findByText('Showing 1–2 of 5 categories')).toBeInTheDocument()
    expect(categoryRow('Accessories')).toBeInTheDocument()

    await typeInto(user, 'Search categories', 'home')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?search=home&per_page=2')
    })
    expect(await screen.findByText('Showing 1–1 of 1 category')).toBeInTheDocument()
    expect(categoryRow('Home Textiles')).toBeInTheDocument()

    await typeInto(user, 'Search categories', 'zzz')
    await waitFor(() => {
      expect(router.state.location.search).toBe('?search=zzz&per_page=2')
    })
    expect(
      await screen.findByRole('heading', { name: 'No categories match that search' }),
    ).toBeInTheDocument()

    const clearButtons = await screen.findAllByRole('button', { name: 'Clear search' })
    await user.click(clearButtons[0] as HTMLElement)
    await waitFor(() => {
      expect(router.state.location.search).toBe('?per_page=2')
    })
    expect(await screen.findByText('Showing 1–2 of 5 categories')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'No categories match that search' })).toBeNull()
  })

  it('paginates categories and handles a page past the end', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router, unmount } = renderApp('/admin/categories?per_page=2')

    expect(await screen.findByText('Showing 1–2 of 5 categories')).toBeInTheDocument()
    const pagination = screen.getByRole('navigation', { name: 'Admin category pages' })

    await user.click(within(pagination).getByRole('button', { name: 'Next page' }))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=2&per_page=2')
    })
    expect(await screen.findByText('Showing 3–4 of 5 categories')).toBeInTheDocument()

    await user.click(
      within(screen.getByRole('navigation', { name: 'Admin category pages' })).getByRole('button', {
        name: 'Page 3',
      }),
    )
    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=3&per_page=2')
    })
    expect(await screen.findByText('Showing 5–5 of 5 categories')).toBeInTheDocument()
    expect(categoryRow('Workspace')).toBeInTheDocument()

    unmount()

    const pastEnd = renderApp('/admin/categories?page=9&per_page=2')
    expect(
      await screen.findByRole('heading', { name: 'No categories on this page' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Back to page 1' }))
    await waitFor(() => {
      expect(pastEnd.router.state.location.search).toBe('?per_page=2')
    })
    expect(await screen.findByText('Showing 1–2 of 5 categories')).toBeInTheDocument()
  })

  it('shows loading, error recovery, and an empty category state', async () => {
    const user = userEvent.setup()
    let attempts = 0

    server.use(
      http.get('/api/v1/admin/categories', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json(
            { message: 'Category service is offline.', code: 'server_error' },
            { status: 503 },
          )
        }

        return HttpResponse.json(categoriesPayload())
      }),
    )

    signInAs(adminUser)
    const { unmount } = renderApp('/admin/categories')

    expect(await screen.findByRole('heading', { level: 1, name: 'Categories' })).toBeInTheDocument()
    expect(screen.getByText('Loading categories…')).toBeInTheDocument()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('We could not load categories')
    expect(alert).toHaveTextContent('Category service is offline.')

    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Showing 1–5 of 5 categories')).toBeInTheDocument()
    expect(attempts).toBe(2)

    unmount()
    server.resetHandlers()

    setMockCategories([])
    renderApp('/admin/categories')

    expect(await screen.findByRole('heading', { name: 'No categories yet' })).toBeInTheDocument()
    expect(screen.getByText('Showing 0–0 of 0 categories')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Add category' }).length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('validates a new category, shows server errors, and creates it after recovery', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    const { router } = renderApp('/admin/categories')

    await screen.findByText('Showing 1–5 of 5 categories')
    await user.click(screen.getByRole('button', { name: 'Add category' }))

    const dialog = await screen.findByRole('dialog', { name: 'New category' })
    expect(within(dialog).getByLabelText(/^Category name/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Description (optional)')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Create category' }))
    expect(await within(dialog).findByText('Enter a category name.')).toBeInTheDocument()
    expect(mockState.categories).toHaveLength(5)

    await user.type(within(dialog).getByLabelText(/^Category name/), 'Accessories')
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }))
    expect(await within(dialog).findByText('The name has already been taken.')).toBeInTheDocument()
    expect(mockState.categories).toHaveLength(5)

    server.use(
      http.post('/api/v1/admin/categories', () =>
        HttpResponse.json(
          {
            message: 'The given data was invalid.',
            code: 'validation_failed',
            errors: {
              name: ['The name field is required.'],
              description: ['The description field must be a string.'],
              slug: ['The slug field is invalid.'],
            },
          },
          { status: 422 },
        ),
      ),
    )

    await user.click(within(dialog).getByRole('button', { name: 'Create category' }))
    expect(await within(dialog).findByText('The name field is required.')).toBeInTheDocument()
    expect(within(dialog).getByText('The description field must be a string.')).toBeInTheDocument()
    expect(within(dialog).getByText('We could not save this category')).toBeInTheDocument()
    expect(within(dialog).getByText('The slug field is invalid.')).toBeInTheDocument()

    server.resetHandlers()
    signInAs(adminUser)
    await typeInto(user, 'Category name', 'Bedroom')
    await typeInto(user, 'Description (optional)', 'Soft layers for restful nights.')
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }))

    expect(await screen.findByText('Category created')).toBeInTheDocument()
    expect(screen.getByText('"Bedroom" is now available for products.')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(await screen.findByText('Showing 1–6 of 6 categories')).toBeInTheDocument()
    expect(router.state.location.search).toBe('')
    expect(categoryRow('Bedroom')).toHaveTextContent('/bedroom')
    expect(categoryRow('Bedroom')).toHaveTextContent('Soft layers for restful nights.')
    expect(categoryRow('Bedroom')).toHaveTextContent('0 products')
    expect(mockState.categories.at(-1)).toMatchObject({
      id: 6,
      name: 'Bedroom',
      slug: 'bedroom',
      description: 'Soft layers for restful nights.',
    })
  })

  it('shows generic save failures in the category dialog', async () => {
    const user = userEvent.setup()
    server.use(
      http.post('/api/v1/admin/categories', () =>
        HttpResponse.json(
          { message: 'Category storage is unavailable.', code: 'server_error' },
          { status: 500 },
        ),
      ),
    )
    signInAs(adminUser)
    renderApp('/admin/categories')

    await screen.findByText('Showing 1–5 of 5 categories')
    await user.click(screen.getByRole('button', { name: 'Add category' }))
    const dialog = await screen.findByRole('dialog', { name: 'New category' })

    await user.type(within(dialog).getByLabelText(/^Category name/), 'Outdoor')
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }))

    expect(await within(dialog).findByText('We could not save this category')).toBeInTheDocument()
    expect(within(dialog).getByText('Category storage is unavailable.')).toBeInTheDocument()
    expect(mockState.categories).toHaveLength(5)

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })

  it('edits an existing category and keeps its slug', async () => {
    const user = userEvent.setup()
    signInAs(adminUser)
    renderApp('/admin/categories')

    await screen.findByText('Showing 1–5 of 5 categories')
    await user.click(screen.getByRole('button', { name: 'Edit Lighting' }))

    const dialog = await screen.findByRole('dialog', { name: 'Edit category' })
    expect(fieldByLabel('Category name')).toHaveValue('Lighting')
    expect(fieldByLabel('Description (optional)')).toHaveValue('Warm light for quiet corners.')

    await typeInto(user, 'Category name', 'Lamps & Lighting')
    await typeInto(user, 'Description (optional)', 'Sculptural light for quiet corners.')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Category updated')).toBeInTheDocument()
    expect(screen.getByText('Changes to "Lamps & Lighting" have been saved.')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    const row = categoryRow('Lamps & Lighting')
    expect(row).toHaveTextContent('/lighting')
    expect(row).toHaveTextContent('Sculptural light for quiet corners.')
    expect(mockState.categories.find((category) => category.id === 4)).toMatchObject({
      name: 'Lamps & Lighting',
      slug: 'lighting',
      description: 'Sculptural light for quiet corners.',
    })
    expect(mockState.products[0]?.category).toMatchObject({
      id: 4,
      name: 'Lamps & Lighting',
      slug: 'lighting',
    })
  })

  it('warns about categories in use, surfaces conflicts, and deletes empty categories', async () => {
    const user = userEvent.setup()
    setMockCategories([...categoriesFixture, bedroomCategory])
    signInAs(adminUser)
    renderApp('/admin/categories')

    expect(await screen.findByText('Showing 1–6 of 6 categories')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete Home Textiles' }))
    const conflictDialog = await screen.findByRole('dialog', { name: 'Delete this category?' })
    expect(conflictDialog).toHaveTextContent(
      '"Home Textiles" is still used by 2 products. Move or remove those products before deleting the category.',
    )

    await user.click(within(conflictDialog).getByRole('button', { name: 'Delete category' }))
    expect(
      await within(conflictDialog).findByText(
        'This category cannot be deleted while products still reference it.',
      ),
    ).toBeInTheDocument()
    expect(conflictDialog).toBeInTheDocument()
    expect(mockState.categories).toHaveLength(6)

    await user.click(within(conflictDialog).getByRole('button', { name: 'Keep category' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    await user.click(screen.getByRole('button', { name: 'Delete Bedroom' }))
    const deleteDialog = await screen.findByRole('dialog', { name: 'Delete this category?' })
    expect(deleteDialog).toHaveTextContent(
      '"Bedroom" will be removed from the catalog. This cannot be undone.',
    )

    await user.click(within(deleteDialog).getByRole('button', { name: 'Delete category' }))

    expect(await screen.findByText('Category deleted')).toBeInTheDocument()
    expect(screen.getByText('"Bedroom" has been removed.')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(await screen.findByText('Showing 1–5 of 5 categories')).toBeInTheDocument()
    expect(screen.queryByText('Bedroom')).toBeNull()
    expect(mockState.categories).toHaveLength(5)

    server.use(
      http.delete('/api/v1/admin/categories/:category', () =>
        HttpResponse.json(
          { message: 'Category deletion is temporarily unavailable.', code: 'server_error' },
          { status: 500 },
        ),
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Delete Workspace' }))
    const errorDialog = await screen.findByRole('dialog', { name: 'Delete this category?' })
    await user.click(within(errorDialog).getByRole('button', { name: 'Delete category' }))
    expect(
      await within(errorDialog).findByText('Category deletion is temporarily unavailable.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Delete this category?' })).toBeInTheDocument()

    await user.click(within(errorDialog).getByRole('button', { name: 'Keep category' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(categoryRow('Workspace')).toBeInTheDocument()
  })
})
