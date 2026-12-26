import { describe, expect, it } from 'vitest'
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatQuantity,
  formatTime,
  orderStatusLabel,
  paymentStatusLabel,
} from './format'
import { clamp, cn, firstName, initials, pluralize, safeRedirect } from './utils'

describe('format helpers', () => {
  it('formats money with cents only when present', () => {
    expect(formatMoney(12_900)).toBe('$129')
    expect(formatMoney(12_950)).toBe('$129.50')
    expect(formatMoney(0)).toBe('$0')
    expect(formatMoney(800)).toBe('$8')
    expect(formatMoney(123_456)).toBe('$1,234.56')
  })

  it('formats dates and times in UTC', () => {
    expect(formatDate('2026-05-10T14:30:00.000Z')).toBe('May 10, 2026')
    expect(formatTime('2026-05-10T14:30:00.000Z')).toBe('2:30 PM UTC')
    expect(formatDateTime('2026-05-10T14:30:00.000Z')).toBe('May 10, 2026 · 2:30 PM UTC')
    expect(formatDate(null)).toBe('—')
    expect(formatDate('not-a-date')).toBe('—')
    expect(formatTime(undefined)).toBe('')
    expect(formatDateTime('nope')).toBe('—')
  })

  it('maps order and payment status labels', () => {
    expect(orderStatusLabel('pending')).toBe('Pending')
    expect(orderStatusLabel('processing')).toBe('Processing')
    expect(orderStatusLabel('shipped')).toBe('Shipped')
    expect(orderStatusLabel('delivered')).toBe('Delivered')
    expect(orderStatusLabel('cancelled')).toBe('Cancelled')
    expect(paymentStatusLabel('pending')).toBe('Payment pending')
    expect(paymentStatusLabel('paid')).toBe('Paid')
  })

  it('formats quantities with custom plurals', () => {
    expect(formatQuantity(1, 'item')).toBe('1 item')
    expect(formatQuantity(3, 'item')).toBe('3 items')
    expect(formatQuantity(2, 'category', 'categories')).toBe('2 categories')
  })
})

describe('utility helpers', () => {
  it('joins truthy class names', () => {
    expect(cn('a', false, undefined, 'b', null, '')).toBe('a b')
    expect(cn()).toBe('')
  })

  it('clamps values to a range', () => {
    expect(clamp(5, 1, 10)).toBe(5)
    expect(clamp(0, 1, 10)).toBe(1)
    expect(clamp(50, 1, 10)).toBe(10)
  })

  it('derives a first name and initials', () => {
    expect(firstName('Maya Collins')).toBe('Maya')
    expect(firstName('  Ada  ')).toBe('Ada')
    expect(firstName('')).toBe('')
    expect(initials('Maya Collins')).toBe('MC')
    expect(initials('ada')).toBe('A')
    expect(initials('  ')).toBe('V')
    expect(initials('Mary Jane Watson')).toBe('MW')
  })

  it('pluralizes by count', () => {
    expect(pluralize(1, 'piece')).toBe('piece')
    expect(pluralize(0, 'piece')).toBe('pieces')
    expect(pluralize(2, 'category', 'categories')).toBe('categories')
  })

  it('allows only safe same-origin redirect targets', () => {
    expect(safeRedirect('/products?category=lighting#top')).toBe('/products?category=lighting#top')
    expect(safeRedirect('/account/orders/5')).toBe('/account/orders/5')
    expect(safeRedirect(null)).toBe('/')
    expect(safeRedirect('', '/products')).toBe('/products')

    expect(safeRedirect('https://evil.example/steal')).toBe('/')
    expect(safeRedirect('//evil.example/steal')).toBe('/')
    expect(safeRedirect('/\\evil.example')).toBe('/')
    expect(safeRedirect('javascript:alert(1)')).toBe('/')
    expect(safeRedirect('/products\r\nSet-Cookie: a=b')).toBe('/')
    expect(safeRedirect('/login')).toBe('/')
    expect(safeRedirect('/login?redirect=/cart')).toBe('/')
    expect(safeRedirect('/register')).toBe('/')
    expect(safeRedirect('/register?x=1', '/cart')).toBe('/cart')
  })
})
