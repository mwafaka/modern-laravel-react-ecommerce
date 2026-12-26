import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/render'

describe('storefront shell', () => {
  it('renders the home page with landmarks, categories, and featured products', async () => {
    renderApp('/')

    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeInTheDocument()
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument()

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /objects that make a house feel like yours/i,
      }),
    ).toBeInTheDocument()

    expect(await screen.findByRole('link', { name: /lighting 1 piece/i })).toHaveAttribute(
      'href',
      '/products?category=lighting',
    )
    expect(await screen.findByRole('link', { name: /aria desk lamp/i })).toHaveAttribute(
      'href',
      '/products/aria-desk-lamp',
    )
    expect(screen.getByRole('link', { name: /shop the collection/i })).toHaveAttribute(
      'href',
      '/products',
    )
    expect(screen.getByRole('link', { name: 'API docs' })).toHaveAttribute('href', '/docs')
  })

  it('navigates from the mobile menu drawer', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/')

    await screen.findByRole('heading', { level: 1, name: /objects that make a house/i })

    await user.click(screen.getByRole('button', { name: 'Open menu' }))

    const dialog = await screen.findByRole('dialog', { name: 'Menu' })
    expect(within(dialog).getByRole('link', { name: 'Shop all' })).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: /create an account/i })).toHaveAttribute(
      'href',
      '/register',
    )

    await user.click(within(dialog).getByRole('link', { name: /lighting/i }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
    })
    expect(router.state.location.pathname).toBe('/products')
    expect(router.state.location.search).toBe('?category=lighting')
    expect(await screen.findByRole('heading', { level: 1, name: 'Lighting' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('shows a helpful 404 page for unknown routes', async () => {
    renderApp('/not-a-real-page')

    expect(
      await screen.findByRole('heading', { level: 1, name: /wandered off the shelf/i }),
    ).toBeInTheDocument()
    const main = screen.getByRole('main')
    expect(within(main).getByRole('link', { name: /back to home/i })).toHaveAttribute('href', '/')
    expect(within(main).getByRole('link', { name: /browse the collection/i })).toHaveAttribute(
      'href',
      '/products',
    )
    expect(document.title).toBe('Page not found — Veyra')
  })
})
