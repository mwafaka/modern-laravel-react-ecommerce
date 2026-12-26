import { describe, expect, it } from 'vitest'
import { ariaDeskLamp, canvasMarketTote, categoriesFixture } from '../../test/fixtures'
import {
  CATEGORY_SERVER_FIELDS,
  EMPTY_CATEGORY_FORM,
  EMPTY_PRODUCT_FORM,
  PRODUCT_SERVER_FIELD_MAP,
  categoryFormSchema,
  categoryFormValuesToPayload,
  categoryToFormValues,
  centsToDollarInput,
  dollarsInputToCents,
  isOrderTargetStatus,
  orderStatusFormSchema,
  productFormSchema,
  productFormValuesToPayload,
  productToFormValues,
  type ProductFormValues,
} from './schemas'

interface ValidationIssue {
  message: string
  path: unknown[]
}

function failedIssues(result: {
  success: boolean
  error?: { issues: ValidationIssue[] }
}): ValidationIssue[] {
  if (result.success) {
    throw new Error('Expected validation to fail, but it succeeded')
  }

  return (result.error?.issues ?? []).map((issue) => ({
    message: issue.message,
    path: issue.path,
  }))
}

const baseProductForm: ProductFormValues = {
  category_id: '4',
  name: 'Stoneware Vase',
  sku: 'VY-NEW-001',
  description: 'A hand-thrown vase with a matte glaze.',
  price: '49.5',
  compare_at_price: '60',
  stock_quantity: '7',
  is_active: true,
  is_featured: false,
}

describe('dollar helpers', () => {
  it('converts valid dollar input strings to integer cents', () => {
    expect(dollarsInputToCents('49')).toBe(4900)
    expect(dollarsInputToCents('49.5')).toBe(4950)
    expect(dollarsInputToCents('49.99')).toBe(4999)
    expect(dollarsInputToCents('0')).toBe(0)
    expect(dollarsInputToCents('0.01')).toBe(1)
    expect(dollarsInputToCents('  12.30  ')).toBe(1230)
    expect(dollarsInputToCents('1000000')).toBe(100_000_000)
  })

  it('rejects malformed, negative, or unsafe dollar input', () => {
    expect(dollarsInputToCents('')).toBeNull()
    expect(dollarsInputToCents('.5')).toBeNull()
    expect(dollarsInputToCents('49.')).toBeNull()
    expect(dollarsInputToCents('1,000')).toBeNull()
    expect(dollarsInputToCents('49.999')).toBeNull()
    expect(dollarsInputToCents('abc')).toBeNull()
    expect(dollarsInputToCents('-1')).toBeNull()
    expect(dollarsInputToCents('1e3')).toBeNull()
    expect(dollarsInputToCents('999999999999999999999')).toBeNull()
  })

  it('formats cents back into compact dollar input strings', () => {
    expect(centsToDollarInput(null)).toBe('')
    expect(centsToDollarInput(undefined)).toBe('')
    expect(centsToDollarInput(0)).toBe('0')
    expect(centsToDollarInput(1)).toBe('0.01')
    expect(centsToDollarInput(129)).toBe('1.29')
    expect(centsToDollarInput(100)).toBe('1')
    expect(centsToDollarInput(4950)).toBe('49.50')
    expect(centsToDollarInput(12_900)).toBe('129')
  })
})

describe('category form schema', () => {
  it('requires a category name and enforces length limits', () => {
    expect(failedIssues(categoryFormSchema.safeParse({ name: '', description: '' }))).toEqual([
      { message: 'Enter a category name.', path: ['name'] },
    ])
    expect(
      failedIssues(categoryFormSchema.safeParse({ name: '   ', description: '' }))[0]?.message,
    ).toBe('Enter a category name.')

    const longName = failedIssues(
      categoryFormSchema.safeParse({ name: 'a'.repeat(101), description: '' }),
    )
    expect(longName[0]).toMatchObject({
      path: ['name'],
      message: 'Name must be 100 characters or fewer.',
    })

    const longDescription = failedIssues(
      categoryFormSchema.safeParse({ name: 'Textiles', description: 'a'.repeat(2001) }),
    )
    expect(longDescription[0]).toMatchObject({
      path: ['description'],
      message: 'Description must be 2,000 characters or fewer.',
    })

    expect(
      categoryFormSchema.safeParse({ name: 'a'.repeat(100), description: 'b'.repeat(2000) })
        .success,
    ).toBe(true)
  })

  it('trims values and converts blank descriptions to null in payloads', () => {
    const parsed = categoryFormSchema.parse({
      name: '  Bedroom  ',
      description: '  Soft layers for restful nights.  ',
    })
    expect(parsed).toEqual({
      name: 'Bedroom',
      description: 'Soft layers for restful nights.',
    })
    expect(categoryFormValuesToPayload(parsed)).toEqual({
      name: 'Bedroom',
      description: 'Soft layers for restful nights.',
    })
    expect(categoryFormValuesToPayload({ name: ' Bedroom ', description: '   ' })).toEqual({
      name: 'Bedroom',
      description: null,
    })
    expect(EMPTY_CATEGORY_FORM).toEqual({ name: '', description: '' })
    expect(CATEGORY_SERVER_FIELDS).toEqual(['name', 'description'])
  })

  it('maps existing categories to and from form values', () => {
    expect(categoryToFormValues(categoriesFixture[0]!)).toEqual({
      name: 'Accessories',
      description: 'Small useful things for carrying and keeping.',
    })
    expect(categoryToFormValues({ ...categoriesFixture[0]!, description: null })).toEqual({
      name: 'Accessories',
      description: '',
    })
  })
})

describe('product form schema', () => {
  it('accepts a complete valid product and trimmed values', () => {
    const result = productFormSchema.safeParse({
      ...baseProductForm,
      category_id: ' 4 ',
      name: '  Stoneware Vase  ',
      sku: ' vy-new-001 ',
      description: '  Hand thrown.  ',
      price: ' 49.5 ',
      stock_quantity: ' 7 ',
    })
    expect(result.success).toBe(true)
    if (!result.success) {
      throw new Error('Expected a valid product form')
    }
    expect(result.data).toMatchObject({
      category_id: '4',
      name: 'Stoneware Vase',
      sku: 'vy-new-001',
      description: 'Hand thrown.',
      price: '49.5',
      compare_at_price: '60',
      stock_quantity: '7',
      is_active: true,
      is_featured: false,
    })
  })

  it('accepts boundary values and an empty compare-at price', () => {
    expect(
      productFormSchema.safeParse({
        ...baseProductForm,
        price: '1000000',
        compare_at_price: '1000000',
        stock_quantity: '1000000',
      }).success,
    ).toBe(true)
    expect(
      productFormSchema.safeParse({
        ...baseProductForm,
        compare_at_price: '49.5',
      }).success,
    ).toBe(true)
    expect(
      productFormSchema.safeParse({
        ...baseProductForm,
        compare_at_price: '',
      }).success,
    ).toBe(true)
    expect(
      productFormSchema.safeParse({
        ...baseProductForm,
        compare_at_price: '   ',
      }).success,
    ).toBe(true)
  })

  it('reports field-specific validation messages', () => {
    const cases: Array<[string, Partial<ProductFormValues>, string]> = [
      ['category_id', { category_id: '' }, 'Choose a category.'],
      ['name', { name: '' }, 'Enter a product name.'],
      ['name', { name: 'a'.repeat(161) }, 'Name must be 160 characters or fewer.'],
      ['sku', { sku: '' }, 'Enter a SKU.'],
      ['sku', { sku: 'A'.repeat(65) }, 'SKU must be 64 characters or fewer.'],
      ['sku', { sku: 'bad sku!' }, 'Use only letters, numbers, dots, dashes, and underscores.'],
      ['description', { description: '' }, 'Enter a product description.'],
      [
        'description',
        { description: 'a'.repeat(20_001) },
        'Description must be 20,000 characters or fewer.',
      ],
      ['price', { price: '' }, 'Enter a price.'],
      ['price', { price: 'abc' }, 'Enter a price like 49 or 49.99.'],
      ['price', { price: '0' }, 'Price must be at least $0.01.'],
      ['price', { price: '0.00' }, 'Price must be at least $0.01.'],
      ['price', { price: '1000000.01' }, 'Price must be $1,000,000 or less.'],
      ['compare_at_price', { compare_at_price: 'abc' }, 'Enter a price like 49 or 49.99.'],
      ['compare_at_price', { compare_at_price: '0' }, 'Price must be at least $0.01.'],
      ['compare_at_price', { compare_at_price: '1000000.01' }, 'Price must be $1,000,000 or less.'],
      ['stock_quantity', { stock_quantity: '' }, 'Enter a stock quantity.'],
      ['stock_quantity', { stock_quantity: '1.5' }, 'Stock must be a whole number.'],
      ['stock_quantity', { stock_quantity: '-1' }, 'Stock must be a whole number.'],
      ['stock_quantity', { stock_quantity: 'abc' }, 'Stock must be a whole number.'],
      ['stock_quantity', { stock_quantity: '1000001' }, 'Stock must be 1,000,000 or fewer.'],
      [
        'stock_quantity',
        { stock_quantity: '99999999999999999999' },
        'Stock must be a whole number.',
      ],
    ]

    for (const [field, override, expected] of cases) {
      const issues = failedIssues(productFormSchema.safeParse({ ...baseProductForm, ...override }))
      const messages = issues.map((issue) => issue.message)
      expect(messages, `${field}: ${JSON.stringify(override)}`).toContain(expected)
    }
  })

  it('requires the compare-at price to be at least the price when provided', () => {
    const issues = failedIssues(
      productFormSchema.safeParse({
        ...baseProductForm,
        price: '49.5',
        compare_at_price: '40',
      }),
    )
    expect(issues).toContainEqual({
      path: ['compare_at_price'],
      message: 'The compare-at price must be greater than or equal to the price.',
    })
    expect(
      productFormSchema.safeParse({
        ...baseProductForm,
        compare_at_price: '0.50',
      }).success,
    ).toBe(false)
  })

  it('exposes empty defaults and maps products to and from form values', () => {
    expect(EMPTY_PRODUCT_FORM).toEqual({
      category_id: '',
      name: '',
      sku: '',
      description: '',
      price: '',
      compare_at_price: '',
      stock_quantity: '',
      is_active: true,
      is_featured: false,
    })

    expect(productToFormValues(ariaDeskLamp)).toEqual({
      category_id: '4',
      name: 'Aria Desk Lamp',
      sku: 'VY-LGT-001',
      description: ariaDeskLamp.description,
      price: '129',
      compare_at_price: '159',
      stock_quantity: '12',
      is_active: true,
      is_featured: true,
    })
    expect(productToFormValues(canvasMarketTote)).toMatchObject({
      category_id: '1',
      price: '42',
      compare_at_price: '',
      stock_quantity: '15',
      is_active: true,
      is_featured: false,
    })
  })

  it('builds payloads with normalized SKU, integer cents, and nullable compare-at price', () => {
    expect(
      productFormValuesToPayload({
        ...baseProductForm,
        category_id: ' 4 ',
        name: ' Stoneware Vase ',
        sku: ' vy-new-001 ',
        description: ' Hand-thrown. ',
        price: '49.5',
        compare_at_price: '60',
        stock_quantity: '07',
        is_active: true,
        is_featured: true,
      }),
    ).toEqual({
      category_id: 4,
      name: 'Stoneware Vase',
      sku: 'VY-NEW-001',
      description: 'Hand-thrown.',
      price_cents: 4950,
      compare_at_price_cents: 6000,
      stock_quantity: 7,
      is_active: true,
      is_featured: true,
    })

    expect(
      productFormValuesToPayload({
        ...baseProductForm,
        compare_at_price: '   ',
      }),
    ).toMatchObject({
      price_cents: 4950,
      compare_at_price_cents: null,
    })
  })

  it('maps server validation keys onto product form fields', () => {
    expect(PRODUCT_SERVER_FIELD_MAP).toEqual([
      ['category_id', 'category_id'],
      ['name', 'name'],
      ['sku', 'sku'],
      ['description', 'description'],
      ['price_cents', 'price'],
      ['compare_at_price_cents', 'compare_at_price'],
      ['stock_quantity', 'stock_quantity'],
      ['is_active', 'is_active'],
      ['is_featured', 'is_featured'],
    ])
  })
})

describe('order status form schema', () => {
  it('accepts valid fulfilment target statuses and trims notes', () => {
    for (const status of ['processing', 'shipped', 'delivered', 'cancelled'] as const) {
      expect(orderStatusFormSchema.safeParse({ status, note: '' }).success).toBe(true)
    }

    const parsed = orderStatusFormSchema.parse({ status: 'processing', note: '  Packed  ' })
    expect(parsed).toEqual({ status: 'processing', note: 'Packed' })

    expect(
      orderStatusFormSchema.safeParse({
        status: 'shipped',
        note: 'a'.repeat(500),
      }).success,
    ).toBe(true)
    expect(
      orderStatusFormSchema.safeParse({
        status: 'shipped',
        note: `${' '.repeat(10)}${'a'.repeat(500)}${' '.repeat(10)}`,
      }).success,
    ).toBe(true)
  })

  it('rejects pending or unknown statuses and overly long notes', () => {
    const pending = failedIssues(orderStatusFormSchema.safeParse({ status: 'pending', note: '' }))
    expect(pending.length).toBeGreaterThan(0)
    expect(pending[0]?.path).toEqual(['status'])

    const unknown = failedIssues(orderStatusFormSchema.safeParse({ status: 'refunded', note: '' }))
    expect(unknown[0]?.path).toEqual(['status'])

    const longNote = failedIssues(
      orderStatusFormSchema.safeParse({
        status: 'cancelled',
        note: 'a'.repeat(501),
      }),
    )
    expect(longNote[0]).toMatchObject({
      path: ['note'],
      message: 'Note must be 500 characters or fewer.',
    })
  })

  it('identifies target order statuses', () => {
    expect(isOrderTargetStatus('processing')).toBe(true)
    expect(isOrderTargetStatus('shipped')).toBe(true)
    expect(isOrderTargetStatus('delivered')).toBe(true)
    expect(isOrderTargetStatus('cancelled')).toBe(true)
    expect(isOrderTargetStatus('pending')).toBe(false)
    expect(isOrderTargetStatus('')).toBe(false)
    expect(isOrderTargetStatus('refunded')).toBe(false)
  })
})
