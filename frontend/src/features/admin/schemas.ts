import { z } from 'zod'
import type {
  AdminCategoryPayload,
  AdminOrderTargetStatus,
  AdminProductPayload,
  Category,
  Product,
} from '../../lib/types'

const MAX_PRICE_CENTS = 100_000_000
const MAX_STOCK_QUANTITY = 1_000_000
const DOLLAR_PATTERN = /^\d+(\.\d{1,2})?$/

export function dollarsInputToCents(raw: string): number | null {
  const trimmed = raw.trim()

  if (!DOLLAR_PATTERN.test(trimmed)) {
    return null
  }

  const dollars = Number.parseFloat(trimmed)

  if (!Number.isFinite(dollars) || dollars < 0) {
    return null
  }

  const cents = Math.round(dollars * 100)
  return Number.isSafeInteger(cents) ? cents : null
}

export function centsToDollarInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) {
    return ''
  }

  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2)
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export const categoryFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a category name.')
    .max(100, 'Name must be 100 characters or fewer.'),
  description: z.string().trim().max(2000, 'Description must be 2,000 characters or fewer.'),
})

export type CategoryFormValues = z.infer<typeof categoryFormSchema>

export const EMPTY_CATEGORY_FORM: CategoryFormValues = {
  name: '',
  description: '',
}

export function categoryToFormValues(category: Category): CategoryFormValues {
  return {
    name: category.name,
    description: category.description ?? '',
  }
}

export function categoryFormValuesToPayload(values: CategoryFormValues): AdminCategoryPayload {
  const description = values.description.trim()
  return {
    name: values.name.trim(),
    description: description === '' ? null : description,
  }
}

export const CATEGORY_SERVER_FIELDS = ['name', 'description'] as const

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

function validateDollarField(
  value: string,
  ctx: z.RefinementCtx,
  { required }: { required: boolean },
): void {
  const trimmed = value.trim()

  if (trimmed === '') {
    if (required) {
      ctx.addIssue({ code: 'custom', message: 'Enter a price.' })
    }
    return
  }

  const cents = dollarsInputToCents(trimmed)

  if (cents === null) {
    ctx.addIssue({ code: 'custom', message: 'Enter a price like 49 or 49.99.' })
    return
  }

  if (cents < 1) {
    ctx.addIssue({ code: 'custom', message: 'Price must be at least $0.01.' })
    return
  }

  if (cents > MAX_PRICE_CENTS) {
    ctx.addIssue({ code: 'custom', message: 'Price must be $1,000,000 or less.' })
  }
}

const stockQuantityField = z
  .string()
  .trim()
  .min(1, 'Enter a stock quantity.')
  .regex(/^\d+$/, 'Stock must be a whole number.')
  .superRefine((value, ctx) => {
    if (!/^\d+$/.test(value)) {
      return
    }

    const quantity = Number.parseInt(value, 10)

    if (!Number.isSafeInteger(quantity)) {
      ctx.addIssue({ code: 'custom', message: 'Stock must be a whole number.' })
    } else if (quantity > MAX_STOCK_QUANTITY) {
      ctx.addIssue({ code: 'custom', message: 'Stock must be 1,000,000 or fewer.' })
    }
  })

export const productFormSchema = z
  .object({
    category_id: z.string().trim().min(1, 'Choose a category.'),
    name: z
      .string()
      .trim()
      .min(1, 'Enter a product name.')
      .max(160, 'Name must be 160 characters or fewer.'),
    sku: z
      .string()
      .trim()
      .min(1, 'Enter a SKU.')
      .max(64, 'SKU must be 64 characters or fewer.')
      .regex(/^[A-Za-z0-9._-]+$/, 'Use only letters, numbers, dots, dashes, and underscores.'),
    description: z
      .string()
      .trim()
      .min(1, 'Enter a product description.')
      .max(20000, 'Description must be 20,000 characters or fewer.'),
    price: z
      .string()
      .trim()
      .min(1, 'Enter a price.')
      .superRefine((value, ctx) => validateDollarField(value, ctx, { required: true })),
    compare_at_price: z
      .string()
      .trim()
      .superRefine((value, ctx) => validateDollarField(value, ctx, { required: false })),
    stock_quantity: stockQuantityField,
    is_active: z.boolean(),
    is_featured: z.boolean(),
  })
  .superRefine((values, ctx) => {
    if (values.compare_at_price === '') {
      return
    }

    const price = dollarsInputToCents(values.price)
    const compareAt = dollarsInputToCents(values.compare_at_price)

    if (
      price !== null &&
      price >= 1 &&
      price <= MAX_PRICE_CENTS &&
      compareAt !== null &&
      compareAt >= 1 &&
      compareAt <= MAX_PRICE_CENTS &&
      compareAt < price
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['compare_at_price'],
        message: 'The compare-at price must be greater than or equal to the price.',
      })
    }
  })

export type ProductFormValues = z.infer<typeof productFormSchema>

export const EMPTY_PRODUCT_FORM: ProductFormValues = {
  category_id: '',
  name: '',
  sku: '',
  description: '',
  price: '',
  compare_at_price: '',
  stock_quantity: '',
  is_active: true,
  is_featured: false,
}

export function productToFormValues(product: Product): ProductFormValues {
  return {
    category_id: String(product.category.id),
    name: product.name,
    sku: product.sku,
    description: product.description,
    price: centsToDollarInput(product.price_cents),
    compare_at_price: centsToDollarInput(product.compare_at_price_cents),
    stock_quantity: String(product.stock_quantity),
    is_active: product.is_active,
    is_featured: product.is_featured,
  }
}

export function productFormValuesToPayload(values: ProductFormValues): AdminProductPayload {
  const payload: AdminProductPayload = {
    category_id: Number.parseInt(values.category_id, 10),
    name: values.name.trim(),
    sku: values.sku.trim().toUpperCase(),
    description: values.description.trim(),
    price_cents: dollarsInputToCents(values.price) ?? 0,
    compare_at_price_cents:
      values.compare_at_price.trim() === '' ? null : dollarsInputToCents(values.compare_at_price),
    stock_quantity: Number.parseInt(values.stock_quantity, 10),
    is_active: values.is_active,
    is_featured: values.is_featured,
  }

  return payload
}

export const PRODUCT_SERVER_FIELD_MAP = [
  ['category_id', 'category_id'],
  ['name', 'name'],
  ['sku', 'sku'],
  ['description', 'description'],
  ['price_cents', 'price'],
  ['compare_at_price_cents', 'compare_at_price'],
  ['stock_quantity', 'stock_quantity'],
  ['is_active', 'is_active'],
  ['is_featured', 'is_featured'],
] as const satisfies ReadonlyArray<readonly [string, keyof ProductFormValues]>

// ---------------------------------------------------------------------------
// Order status transitions
// ---------------------------------------------------------------------------

const ORDER_TARGET_STATUSES = ['processing', 'shipped', 'delivered', 'cancelled'] as const

export const orderStatusFormSchema = z.object({
  status: z.enum(ORDER_TARGET_STATUSES),
  note: z.string().trim().max(500, 'Note must be 500 characters or fewer.'),
})

export type OrderStatusFormValues = z.infer<typeof orderStatusFormSchema>

export function isOrderTargetStatus(value: string): value is AdminOrderTargetStatus {
  return (ORDER_TARGET_STATUSES as readonly string[]).includes(value)
}
