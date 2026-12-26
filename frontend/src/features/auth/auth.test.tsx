import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { buildDemoCart } from '../../test/fixtures'
import { fieldByLabel, getMain, typeInto } from '../../test/helpers'
import { renderApp } from '../../test/render'
import { setMockCart, signInAs } from '../../test/server'

async function submitLogin(
  user: ReturnType<typeof userEvent.setup>,
  email: string,
  password: string,
) {
  await typeInto(user, 'Email address', email)
  await typeInto(user, 'Password', password)
  await user.click(screen.getByRole('button', { name: /^sign in$/i }))
}

function header(): HTMLElement {
  return screen.getByRole('banner')
}

describe('LoginPage', () => {
  it('signs a customer in and returns them to the requested page', async () => {
    const user = userEvent.setup()
    setMockCart(buildDemoCart())
    const { router } = renderApp('/login?redirect=%2Fcheckout')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in to Veyra' }),
    ).toBeInTheDocument()

    await submitLogin(user, 'customer@veyra.test', 'password')

    expect(await screen.findByRole('heading', { level: 1, name: 'Checkout' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/checkout')
    expect(await screen.findByText('Welcome back, Maya.')).toBeInTheDocument()
    expect(
      within(header()).getByRole('button', { name: 'Sign out Maya Collins' }),
    ).toBeInTheDocument()
    expect(
      within(header()).getByRole('link', { name: 'Shopping bag, 3 items' }),
    ).toBeInTheDocument()
  })

  it('ignores unsafe redirect targets and lands on the home page instead', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/login?redirect=https%3A%2F%2Fevil.example%2Fphish')

    await screen.findByRole('heading', { level: 1, name: 'Sign in to Veyra' })
    await submitLogin(user, 'customer@veyra.test', 'password')

    expect(
      await screen.findByRole('heading', { level: 1, name: /objects that make a house/i }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('validates the form before sending a request', async () => {
    const user = userEvent.setup()
    renderApp('/login')

    await screen.findByRole('heading', { level: 1, name: 'Sign in to Veyra' })
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    expect(await screen.findByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(fieldByLabel('Email address')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('maps wrong credentials to the email field', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/login')

    await screen.findByRole('heading', { level: 1, name: 'Sign in to Veyra' })
    await submitLogin(user, 'customer@veyra.test', 'wrong-password')

    expect(
      await screen.findByText('These credentials do not match our records.'),
    ).toBeInTheDocument()
    expect(fieldByLabel('Email address')).toHaveAttribute('aria-invalid', 'true')
    expect(router.state.location.pathname).toBe('/login')
    expect(document.title).toBe('Sign in — Veyra')
  })

  it('explains when an account has been disabled', async () => {
    const user = userEvent.setup()
    renderApp('/login')

    await screen.findByRole('heading', { level: 1, name: 'Sign in to Veyra' })
    await submitLogin(user, 'disabled@veyra.test', 'password')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('This account has been disabled. Please contact support.')
  })

  it('toggles password visibility', async () => {
    const user = userEvent.setup()
    renderApp('/login')

    await screen.findByRole('heading', { level: 1, name: 'Sign in to Veyra' })
    const password = fieldByLabel('Password')
    expect(password).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')

    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password).toHaveAttribute('type', 'password')
  })
})

describe('RegisterPage', () => {
  it('creates an account, signs the customer in, and continues to the redirect target', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/register?redirect=%2Faccount%2Forders')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create your account' }),
    ).toBeInTheDocument()

    await typeInto(user, 'Full name', 'Nova Reed')
    await typeInto(user, 'Email address', 'nova@veyra.test')
    await typeInto(user, 'Password', 'secret123')
    await typeInto(user, 'Confirm password', 'secret123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Your orders' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/account/orders')
    expect(await screen.findByText('No orders yet')).toBeInTheDocument()
    expect(
      await screen.findByText('Welcome to Veyra, Nova. Your account is ready.'),
    ).toBeInTheDocument()
    expect(within(header()).getByRole('button', { name: 'Sign out Nova Reed' })).toBeInTheDocument()
    expect(within(header()).getByRole('link', { name: 'Shopping bag, empty' })).toBeInTheDocument()
  })

  it('keeps the redirect through the sign-in link', async () => {
    renderApp('/register?redirect=%2Fcart')

    await screen.findByRole('heading', { level: 1, name: 'Create your account' })
    expect(within(getMain()).getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login?redirect=%2Fcart',
    )
  })

  it('validates fields and password confirmation on the client', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/register')

    await screen.findByRole('heading', { level: 1, name: 'Create your account' })
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('Enter your name.')).toBeInTheDocument()
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    expect(screen.getByText('Confirm your password.')).toBeInTheDocument()

    await typeInto(user, 'Full name', 'Nova Reed')
    await typeInto(user, 'Email address', 'nova@veyra.test')
    await typeInto(user, 'Password', 'secret123')
    await typeInto(user, 'Confirm password', 'secret124')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/register')
  })

  it('shows the server error when the email is already registered', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/register')

    await screen.findByRole('heading', { level: 1, name: 'Create your account' })
    await typeInto(user, 'Full name', 'Maya Again')
    await typeInto(user, 'Email address', 'customer@veyra.test')
    await typeInto(user, 'Password', 'secret123')
    await typeInto(user, 'Confirm password', 'secret123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('The email has already been taken.')).toBeInTheDocument()
    expect(fieldByLabel('Email address')).toHaveAttribute('aria-invalid', 'true')
    expect(router.state.location.pathname).toBe('/register')
  })
})

describe('Route guards', () => {
  it('sends guests to sign in with a redirect back to the protected page', async () => {
    const { router } = renderApp('/account/orders')

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toBe('?redirect=%2Faccount%2Forders')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in to Veyra' }),
    ).toBeInTheDocument()
    expect(within(getMain()).getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register?redirect=%2Faccount%2Forders',
    )
  })

  it('preserves the query string when redirecting guests from checkout', async () => {
    const { router } = renderApp('/checkout?source=bag')

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login')
    })
    expect(router.state.location.search).toBe('?redirect=%2Fcheckout%3Fsource%3Dbag')
  })

  it('redirects signed-in customers away from guest-only routes', async () => {
    signInAs()
    const { router } = renderApp('/login?redirect=%2Faccount%2Forders')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Your orders' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/account/orders')
  })

  it('blocks unsafe redirect targets for signed-in customers on guest routes', async () => {
    signInAs()
    const { router } = renderApp('/login?redirect=%2F%2Fevil.example')

    expect(
      await screen.findByRole('heading', { level: 1, name: /objects that make a house/i }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })
})

describe('Header sign out', () => {
  it('signs the customer out, clears the bag indicator, and returns home', async () => {
    const user = userEvent.setup()
    signInAs()
    setMockCart(buildDemoCart())
    const { router } = renderApp('/cart')

    await screen.findByRole('heading', { level: 1, name: 'Your bag' })
    expect(
      await within(header()).findByRole('link', { name: 'Shopping bag, 3 items' }),
    ).toBeInTheDocument()

    await user.click(within(header()).getByRole('button', { name: 'Sign out Maya Collins' }))

    expect(await screen.findByText('You have been signed out.')).toBeInTheDocument()
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(within(header()).getByRole('link', { name: 'Shopping bag, empty' })).toBeInTheDocument()
    expect(within(header()).queryByRole('button', { name: /sign out/i })).not.toBeInTheDocument()
    expect(within(header()).getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login',
    )
  })
})
