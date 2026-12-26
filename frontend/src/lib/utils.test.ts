import { afterEach, describe, expect, it } from 'vitest'
import { clamp, firstName, initials, pluralize, safeRedirect, scrollToTop } from './utils'

describe('safeRedirect', () => {
  it('keeps same-origin paths, queries, and hashes', () => {
    expect(safeRedirect('/products?category=lighting#top')).toBe('/products?category=lighting#top')
    expect(safeRedirect('  /account/orders?page=2  ')).toBe('/account/orders?page=2')
  })

  it('falls back for external, protocol-relative, and backslash targets', () => {
    expect(safeRedirect('https://evil.example/steal')).toBe('/')
    expect(safeRedirect('//evil.example/steal')).toBe('/')
    expect(safeRedirect('/\\evil.example')).toBe('/')
    expect(safeRedirect('/%0d%0a')).toBe('/%0d%0a')
    expect(safeRedirect('/ok\n/next')).toBe('/')
  })

  it('refuses to bounce back into the auth screens', () => {
    expect(safeRedirect('/login?redirect=/cart')).toBe('/')
    expect(safeRedirect('/register', '/account/orders')).toBe('/account/orders')
  })

  it('uses the fallback for empty or missing values', () => {
    expect(safeRedirect(null)).toBe('/')
    expect(safeRedirect('', '/products')).toBe('/products')
  })
})

describe('small formatting helpers', () => {
  afterEach(() => {
    document.documentElement.style.scrollBehavior = ''
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  })

  it('derives names, initials, and clamped numbers', () => {
    expect(firstName('Maya Collins')).toBe('Maya')
    expect(firstName('  Maya  Collins ')).toBe('Maya')
    expect(initials('Maya Collins')).toBe('MC')
    expect(initials('Maya')).toBe('M')
    expect(initials('  ')).toBe('V')
    expect(clamp(120, 1, 99)).toBe(99)
    expect(clamp(0, 1, 99)).toBe(1)
    expect(clamp(5, 1, 99)).toBe(5)
    expect(pluralize(1, 'piece')).toBe('piece')
    expect(pluralize(2, 'piece')).toBe('pieces')
    expect(pluralize(2, 'category', 'categories')).toBe('categories')
  })

  it('jumps scroll position to the top and restores any inline scroll behavior', () => {
    document.documentElement.style.scrollBehavior = 'smooth'
    document.documentElement.scrollTop = 640
    document.body.scrollTop = 640

    scrollToTop()

    expect(document.documentElement.scrollTop).toBe(0)
    expect(document.body.scrollTop).toBe(0)
    expect(document.documentElement.style.scrollBehavior).toBe('smooth')
  })
})
