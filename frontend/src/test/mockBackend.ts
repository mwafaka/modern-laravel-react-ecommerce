import { http, HttpResponse } from 'msw'
import type {
  Cart,
  CartItem,
  CartProduct,
  Category,
  CustomerDetail,
  CustomerSummary,
  DashboardLowStockProduct,
  DashboardMetrics,
  DashboardRecentOrder,
  DashboardSalesPoint,
  DashboardTopProduct,
  OrderDetail,
  OrderItem,
  OrderStatus,
  OrderSummary,
  PaginatedResponse,
  Product,
  ProductImage,
  ShippingDetails,
  StatusHistoryEntry,
  User,
} from '../lib/types'
import {
  adminUser,
  buildCart,
  buildEmptyCart,
  categoriesFixture,
  cloneFixture,
  customerUser,
  customersFixture,
  deliveredOrderFixture,
  pendingOrderFixture,
  processingOrderFixture,
  productsFixture,
  toOrderSummary,
  type CartLineInput,
} from './fixtures'

const MOCK_NOW = '2026-05-12T12:00:00.000Z'
const MOCK_TODAY = '2026-05-12'
const LOW_STOCK_THRESHOLD = 5
const MAX_PRODUCT_IMAGES = 5

interface MockState {
  user: User | null
  cart: Cart
  orders: OrderDetail[]
  products: Product[]
  categories: Category[]
  customers: User[]
  nextOrderId: number
  nextCartItemId: number
  nextHistoryId: number
  nextProductId: number
  nextCategoryId: number
  nextCustomerId: number
  nextImageId: number
}

function createInitialState(): MockState {
  return {
    user: null,
    cart: buildEmptyCart(),
    orders: cloneFixture([pendingOrderFixture, processingOrderFixture, deliveredOrderFixture]),
    products: cloneFixture(productsFixture),
    categories: cloneFixture(categoriesFixture),
    customers: cloneFixture(customersFixture),
    nextOrderId: 104,
    nextCartItemId: 1,
    nextHistoryId: 100,
    nextProductId: 7,
    nextCategoryId: 6,
    nextCustomerId: 50,
    nextImageId: 100,
  }
}

export const mockState: MockState = createInitialState()

export function resetMockState(): void {
  Object.assign(mockState, createInitialState())
}

export function signInAs(user: User = customerUser): void {
  mockState.user = cloneFixture(user)
}

export function signOut(): void {
  mockState.user = null
}

export function setMockCart(cart: Cart): void {
  mockState.cart = cloneFixture(cart)
  mockState.nextCartItemId = Math.max(0, ...cart.items.map((item) => item.id)) + 1
}

export function setMockOrders(orders: OrderDetail[]): void {
  mockState.orders = cloneFixture(orders)
  mockState.nextOrderId = Math.max(100, ...orders.map((order) => order.id)) + 1
  const historyIds = orders.flatMap((order) => order.status_history.map((entry) => entry.id))
  mockState.nextHistoryId = Math.max(100, ...historyIds) + 1
}

export function setMockProducts(products: Product[]): void {
  mockState.products = cloneFixture(products)
  mockState.nextProductId = Math.max(6, ...products.map((product) => product.id)) + 1
  const imageIds = products.flatMap((product) => product.images.map((image) => image.id))
  mockState.nextImageId = Math.max(100, ...imageIds) + 1
}

export function setMockCategories(categories: Category[]): void {
  mockState.categories = cloneFixture(categories)
  mockState.nextCategoryId = Math.max(5, ...categories.map((category) => category.id)) + 1
}

export function setMockCustomers(customers: User[]): void {
  mockState.customers = cloneFixture(customers)
  mockState.nextCustomerId = Math.max(50, ...customers.map((customer) => customer.id)) + 1
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const data: unknown = await request.json()
    return isRecord(data) ? data : {}
  } catch {
    return {}
  }
}

function jsonError(
  status: number,
  message: string,
  code: string,
  errors?: Record<string, string[]>,
) {
  return HttpResponse.json(
    {
      message,
      code,
      ...(errors ? { errors } : {}),
    },
    { status },
  )
}

function unauthenticated() {
  return jsonError(401, 'Unauthenticated.', 'unauthenticated')
}

function integerQuery(value: string | null, fallback: number): number {
  if (value === null || !/^\d+$/.test(value)) {
    return fallback
  }

  const parsed = Number.parseInt(value, 10)
  return Number.isSafeInteger(parsed) ? parsed : fallback
}

function paginated<T>(items: T[], page: number, perPage: number): PaginatedResponse<T> {
  const total = items.length
  const lastPage = Math.max(1, Math.ceil(total / perPage))
  const start = (page - 1) * perPage
  const data = items.slice(start, start + perPage)

  return {
    data,
    links: { first: null, last: null, prev: null, next: null },
    meta: {
      current_page: page,
      from: data.length > 0 ? start + 1 : null,
      last_page: lastPage,
      per_page: perPage,
      to: data.length > 0 ? start + data.length : null,
      total,
    },
  }
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function asNullableString(value: unknown): string | null {
  const trimmed = asTrimmedString(value)
  return trimmed === '' ? null : trimmed
}

function asNumber(value: unknown): number {
  if (typeof value === 'number') {
    return value
  }

  if (typeof value === 'string' && value.trim() !== '') {
    return Number(value)
  }

  return Number.NaN
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

function listProducts(url: URL): PaginatedResponse<Product> {
  const params = url.searchParams
  const search = params.get('search')?.trim().toLowerCase() ?? ''
  const category = params.get('category')?.trim() ?? ''
  const minPrice = integerQuery(params.get('min_price_cents'), -1)
  const maxPrice = integerQuery(params.get('max_price_cents'), -1)
  const featured = params.get('featured')
  const sort = params.get('sort') ?? 'newest'
  const page = Math.max(1, integerQuery(params.get('page'), 1))
  const perPage = Math.min(48, Math.max(1, integerQuery(params.get('per_page'), 12)))

  let result = mockState.products.filter((product) => product.is_active)

  if (search !== '') {
    result = result.filter(
      (product) =>
        product.name.toLowerCase().includes(search) || product.sku.toLowerCase().includes(search),
    )
  }

  if (category !== '') {
    result = result.filter((product) => product.category.slug === category)
  }

  if (minPrice >= 0) {
    result = result.filter((product) => product.price_cents >= minPrice)
  }

  if (maxPrice >= 0) {
    result = result.filter((product) => product.price_cents <= maxPrice)
  }

  if (featured === '1' || featured === 'true') {
    result = result.filter((product) => product.is_featured)
  } else if (featured === '0' || featured === 'false') {
    result = result.filter((product) => !product.is_featured)
  }

  if (sort === 'price_asc') {
    result = [...result].sort((a, b) => a.price_cents - b.price_cents)
  } else if (sort === 'price_desc') {
    result = [...result].sort((a, b) => b.price_cents - a.price_cents)
  } else if (sort === 'name_asc') {
    result = [...result].sort((a, b) => a.name.localeCompare(b.name))
  } else if (sort === 'name_desc') {
    result = [...result].sort((a, b) => b.name.localeCompare(a.name))
  }

  return paginated(result, page, perPage)
}

// ---------------------------------------------------------------------------
// Cart helpers
// ---------------------------------------------------------------------------

function fullProductFor(cartProduct: CartProduct): Product {
  return (
    mockState.products.find((product) => product.id === cartProduct.id) ?? {
      id: cartProduct.id,
      name: cartProduct.name,
      slug: cartProduct.slug,
      sku: `SKU-${cartProduct.id}`,
      description: '',
      price_cents: cartProduct.price_cents,
      compare_at_price_cents: cartProduct.compare_at_price_cents,
      discount_percentage: null,
      currency: 'USD',
      stock_quantity: cartProduct.stock_quantity,
      in_stock: cartProduct.stock_quantity > 0 && cartProduct.is_active,
      is_active: cartProduct.is_active,
      is_featured: false,
      category: { id: 0, name: 'Veyra', slug: 'veyra' },
      images: [],
      primary_image_url: cartProduct.primary_image_url,
      created_at: null,
      updated_at: null,
    }
  )
}

function lineFromCartItem(item: CartItem, recompute = false): CartLineInput {
  const product = fullProductFor(item.product)

  if (recompute || item.available) {
    return { id: item.id, product, quantity: item.quantity }
  }

  return {
    id: item.id,
    product,
    quantity: item.quantity,
    available: false,
    issue: item.issue,
  }
}

function fullProductName(product: Product): string {
  return `"${product.name}"`
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

export const handlers = [
  http.get('/sanctum/csrf-cookie', () => new HttpResponse(null, { status: 204 })),

  // Authentication ---------------------------------------------------------
  http.get('/api/v1/auth/me', () => {
    if (!mockState.user) {
      return unauthenticated()
    }

    return HttpResponse.json({ data: mockState.user })
  }),

  http.post('/api/v1/auth/login', async ({ request }) => {
    const body = await readBody(request)
    const email = asTrimmedString(body.email).toLowerCase()
    const password = asTrimmedString(body.password)
    const account = [adminUser, ...mockState.customers].find(
      (candidate) => candidate.email.toLowerCase() === email,
    )

    if (account && password === 'password') {
      if (!account.is_active) {
        return jsonError(
          403,
          'This account has been disabled. Please contact support.',
          'account_disabled',
        )
      }

      mockState.user = cloneFixture(account)
      return HttpResponse.json({ data: mockState.user })
    }

    return jsonError(422, 'These credentials do not match our records.', 'validation_failed', {
      email: ['These credentials do not match our records.'],
    })
  }),

  http.post('/api/v1/auth/register', async ({ request }) => {
    const body = await readBody(request)
    const name = asTrimmedString(body.name)
    const email = asTrimmedString(body.email).toLowerCase()
    const password = asTrimmedString(body.password)
    const passwordConfirmation = asTrimmedString(body.password_confirmation)

    if ([adminUser, ...mockState.customers].some((user) => user.email.toLowerCase() === email)) {
      return jsonError(422, 'The email has already been taken.', 'validation_failed', {
        email: ['The email has already been taken.'],
      })
    }

    if (password !== passwordConfirmation) {
      return jsonError(422, 'The password confirmation does not match.', 'validation_failed', {
        password_confirmation: ['The password confirmation does not match.'],
      })
    }

    const newUser: User = {
      id: mockState.nextCustomerId++,
      name,
      email,
      role: 'customer',
      is_active: true,
      created_at: new Date().toISOString(),
    }

    mockState.customers.push(cloneFixture(newUser))
    mockState.user = newUser
    mockState.cart = buildEmptyCart()
    mockState.nextCartItemId = 1
    mockState.orders = []
    mockState.nextOrderId = 104
    mockState.nextHistoryId = 100

    return HttpResponse.json({ data: newUser }, { status: 201 })
  }),

  http.post('/api/v1/auth/logout', () => {
    if (!mockState.user) {
      return unauthenticated()
    }

    mockState.user = null
    return new HttpResponse(null, { status: 204 })
  }),

  // Catalog ----------------------------------------------------------------
  http.get('/api/v1/categories', () =>
    HttpResponse.json({
      data: mockState.categories.map((category) => ({
        ...cloneFixture(category),
        products_count: mockState.products.filter((product) => product.category.id === category.id)
          .length,
      })),
    }),
  ),

  http.get('/api/v1/products', ({ request }) => {
    const url = new URL(request.url)
    return HttpResponse.json(listProducts(url))
  }),

  http.get('/api/v1/products/:slug', ({ params }) => {
    const slug = String(params.slug)
    const product = mockState.products.find((candidate) => candidate.slug === slug)

    if (!product) {
      return jsonError(404, 'Product not found.', 'not_found')
    }

    return HttpResponse.json({ data: cloneFixture(product) })
  }),

  // Cart -------------------------------------------------------------------
  http.get('/api/v1/cart', () => {
    if (!mockState.user) {
      return unauthenticated()
    }

    return HttpResponse.json({ data: mockState.cart })
  }),

  http.post('/api/v1/cart/items', async ({ request }) => {
    if (!mockState.user) {
      return unauthenticated()
    }

    const body = await readBody(request)
    const productId = asNumber(body.product_id)
    const quantity = asNumber(body.quantity)

    if (!Number.isInteger(productId) || productId <= 0) {
      return jsonError(422, 'The given data was invalid.', 'validation_failed', {
        product_id: ['The selected product is invalid.'],
      })
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return jsonError(422, 'The given data was invalid.', 'validation_failed', {
        quantity: ['Quantity must be between 1 and 99.'],
      })
    }

    const product = mockState.products.find((candidate) => candidate.id === productId)

    if (!product || !product.is_active || product.stock_quantity <= 0) {
      const message = product
        ? `${fullProductName(product)} is no longer available.`
        : 'This product is no longer available.'

      return jsonError(409, message, 'insufficient_stock', { product_id: [message] })
    }

    const existing = mockState.cart.items.find((item) => item.product.id === product.id)
    const newQuantity = quantity + (existing?.quantity ?? 0)

    if (newQuantity > 99) {
      return jsonError(
        409,
        'You can order at most 99 units of one product.',
        'insufficient_stock',
        {
          quantity: ['You can order at most 99 units of one product.'],
        },
      )
    }

    if (newQuantity > product.stock_quantity) {
      const message = `Only ${product.stock_quantity} units of ${fullProductName(product)} are available.`
      return jsonError(409, message, 'insufficient_stock', { quantity: [message] })
    }

    const lines = mockState.cart.items.map((item) =>
      lineFromCartItem(item, existing?.id === item.id),
    )

    if (existing) {
      const target = lines.find((line) => line.id === existing.id)
      if (target) {
        target.quantity = newQuantity
      }
    } else {
      lines.push({ id: mockState.nextCartItemId++, product, quantity })
    }

    mockState.cart = buildCart(lines)
    return HttpResponse.json({ data: mockState.cart }, { status: 201 })
  }),

  http.patch('/api/v1/cart/items/:cartItem', async ({ request, params }) => {
    if (!mockState.user) {
      return unauthenticated()
    }

    const itemId = Number(String(params.cartItem))
    const body = await readBody(request)
    const quantity = asNumber(body.quantity)

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      return jsonError(422, 'The given data was invalid.', 'validation_failed', {
        quantity: ['Quantity must be between 1 and 99.'],
      })
    }

    const existing = mockState.cart.items.find((item) => item.id === itemId)

    if (!existing) {
      return jsonError(404, 'Cart item not found.', 'not_found')
    }

    const product = fullProductFor(existing.product)

    if (!product.is_active || product.stock_quantity <= 0) {
      const message = `${fullProductName(product)} is no longer available.`
      return jsonError(409, message, 'insufficient_stock', { quantity: [message] })
    }

    if (quantity > product.stock_quantity) {
      const message = `Only ${product.stock_quantity} units of ${fullProductName(product)} are available.`
      return jsonError(409, message, 'insufficient_stock', { quantity: [message] })
    }

    const lines = mockState.cart.items.map((item) => {
      if (item.id === itemId) {
        return { id: item.id, product: fullProductFor(item.product), quantity }
      }
      return lineFromCartItem(item)
    })

    mockState.cart = buildCart(lines)
    return HttpResponse.json({ data: mockState.cart })
  }),

  http.delete('/api/v1/cart/items/:cartItem', ({ params }) => {
    if (!mockState.user) {
      return unauthenticated()
    }

    const itemId = Number(String(params.cartItem))

    if (!mockState.cart.items.some((item) => item.id === itemId)) {
      return jsonError(404, 'Cart item not found.', 'not_found')
    }

    const lines = mockState.cart.items
      .filter((item) => item.id !== itemId)
      .map((item) => lineFromCartItem(item))

    mockState.cart = buildCart(lines)
    return HttpResponse.json({ data: mockState.cart })
  }),

  // Checkout ---------------------------------------------------------------
  http.post('/api/v1/checkout', async ({ request }) => {
    if (!mockState.user) {
      return unauthenticated()
    }

    const body = await readBody(request)
    const fieldErrors: Record<string, string[]> = {}

    const requiredTextFields: Array<[string, number]> = [
      ['shipping_name', 120],
      ['shipping_phone', 30],
      ['shipping_address_line1', 180],
      ['shipping_city', 100],
      ['shipping_state', 100],
      ['shipping_postal_code', 20],
    ]

    for (const [field, max] of requiredTextFields) {
      const value = asTrimmedString(body[field])

      if (value === '') {
        fieldErrors[field] = ['The field is required.']
      } else if (value.length > max) {
        fieldErrors[field] = [`The field must not be greater than ${max} characters.`]
      }
    }

    const phone = asTrimmedString(body.shipping_phone)
    if (phone !== '' && !/^(?=.*\d)[0-9+\-().\s]+$/.test(phone)) {
      fieldErrors.shipping_phone = ['The shipping phone field format is invalid.']
    }

    const country = asTrimmedString(body.shipping_country)
    if (country === '') {
      fieldErrors.shipping_country = ['The field is required.']
    } else if (!/^[A-Z]{2}$/.test(country)) {
      fieldErrors.shipping_country = ['The shipping country field format is invalid.']
    }

    const addressLine2 = asTrimmedString(body.shipping_address_line2)
    if (addressLine2.length > 180) {
      fieldErrors.shipping_address_line2 = ['Address line 2 must be 180 characters or fewer.']
    }

    const note = asTrimmedString(body.customer_note)
    if (note.length > 500) {
      fieldErrors.customer_note = ['The note must not be greater than 500 characters.']
    }

    if (asTrimmedString(body.payment_method) !== 'cod') {
      fieldErrors.payment_method = ['The selected payment method is invalid.']
    }

    if (Object.keys(fieldErrors).length > 0) {
      return jsonError(422, 'The given data was invalid.', 'validation_failed', fieldErrors)
    }

    if (mockState.cart.items.length === 0) {
      return jsonError(409, 'Your cart is empty.', 'cart_empty')
    }

    const unavailable = mockState.cart.items.filter((item) => !item.available)

    if (unavailable.length > 0) {
      return jsonError(
        409,
        'Some items in your cart are no longer available.',
        'insufficient_stock',
        {
          items: unavailable.map((item) => item.issue ?? `"${item.product.name}" is unavailable.`),
        },
      )
    }

    const user = mockState.user
    const now = new Date().toISOString()
    const orderId = mockState.nextOrderId++
    const shipping: ShippingDetails = {
      name: asTrimmedString(body.shipping_name),
      phone: asTrimmedString(body.shipping_phone),
      address_line1: asTrimmedString(body.shipping_address_line1),
      address_line2: asNullableString(body.shipping_address_line2),
      city: asTrimmedString(body.shipping_city),
      state: asTrimmedString(body.shipping_state),
      postal_code: asTrimmedString(body.shipping_postal_code),
      country,
    }

    const items: OrderItem[] = mockState.cart.items.map((item, index) => {
      const fullProduct = mockState.products.find((product) => product.id === item.product.id)

      return {
        id: index + 1,
        product_id: item.product.id,
        name: item.product.name,
        sku: fullProduct?.sku ?? `SKU-${item.product.id}`,
        image_url: item.product.primary_image_url,
        unit_price_cents: item.unit_price_cents,
        quantity: item.quantity,
        line_total_cents: item.line_total_cents,
      }
    })

    const historyEntry: StatusHistoryEntry = {
      id: mockState.nextHistoryId++,
      from_status: null,
      to_status: 'pending',
      note: 'Order placed',
      changed_by: { id: user.id, name: user.name },
      created_at: now,
    }

    const order: OrderDetail = {
      id: orderId,
      order_number: `VY-01J9TEST${String(orderId).padStart(10, '0')}`,
      status: 'pending',
      payment_status: 'pending',
      payment_method: 'cod',
      customer: { id: user.id, name: user.name, email: user.email },
      subtotal_cents: mockState.cart.subtotal_cents,
      shipping_total_cents: mockState.cart.shipping_total_cents,
      total_cents: mockState.cart.total_cents,
      currency: mockState.cart.currency,
      total_quantity: mockState.cart.total_quantity,
      placed_at: now,
      shipping,
      customer_note: asNullableString(body.customer_note),
      items,
      created_at: now,
      updated_at: now,
      status_history: [historyEntry],
    }

    mockState.orders.unshift(order)
    mockState.cart = buildEmptyCart()
    mockState.nextCartItemId = 1

    return HttpResponse.json({ data: order }, { status: 201 })
  }),

  // Orders -----------------------------------------------------------------
  http.get('/api/v1/orders', ({ request }) => {
    if (!mockState.user) {
      return unauthenticated()
    }

    const url = new URL(request.url)
    const page = Math.max(1, integerQuery(url.searchParams.get('page'), 1))
    const perPage = Math.min(50, Math.max(1, integerQuery(url.searchParams.get('per_page'), 10)))

    const sorted = [...mockState.orders].sort((a, b) => {
      const dateDiff = new Date(b.placed_at).getTime() - new Date(a.placed_at).getTime()
      return dateDiff !== 0 ? dateDiff : b.id - a.id
    })

    const summaries: OrderSummary[] = sorted.map((order) => toOrderSummary(order))
    return HttpResponse.json(paginated(summaries, page, perPage))
  }),

  http.get('/api/v1/orders/:order', ({ params }) => {
    if (!mockState.user) {
      return unauthenticated()
    }

    const orderId = Number(String(params.order))
    const order = mockState.orders.find((candidate) => candidate.id === orderId)

    if (!order) {
      return jsonError(404, 'Order not found.', 'not_found')
    }

    if (order.customer.id !== mockState.user.id) {
      return jsonError(403, 'This action is unauthorized.', 'forbidden')
    }

    return HttpResponse.json({ data: cloneFixture(order) })
  }),

  http.post('/api/v1/orders/:order/cancel', async ({ request, params }) => {
    if (!mockState.user) {
      return unauthenticated()
    }

    const orderId = Number(String(params.order))
    const order = mockState.orders.find((candidate) => candidate.id === orderId)

    if (!order) {
      return jsonError(404, 'Order not found.', 'not_found')
    }

    if (order.customer.id !== mockState.user.id) {
      return jsonError(403, 'This action is unauthorized.', 'forbidden')
    }

    const body = await readBody(request)
    const rawNote = body.note

    if (rawNote !== undefined && rawNote !== null && typeof rawNote !== 'string') {
      return jsonError(422, 'The given data was invalid.', 'validation_failed', {
        note: ['The note must be a string.'],
      })
    }

    const note = typeof rawNote === 'string' ? rawNote.trim() : ''

    if (note.length > 500) {
      return jsonError(422, 'The given data was invalid.', 'validation_failed', {
        note: ['The note must not be greater than 500 characters.'],
      })
    }

    if (order.status !== 'pending') {
      return jsonError(409, 'Only pending orders can be cancelled.', 'invalid_order_transition')
    }

    const now = new Date().toISOString()
    const user = mockState.user
    const entry: StatusHistoryEntry = {
      id: mockState.nextHistoryId++,
      from_status: 'pending',
      to_status: 'cancelled',
      note: note === '' ? 'Cancelled by customer' : note,
      changed_by: { id: user.id, name: user.name },
      created_at: now,
    }

    order.status = 'cancelled'
    order.updated_at = now
    order.status_history = [...order.status_history, entry]

    return HttpResponse.json({ data: cloneFixture(order) })
  }),

  // Admin: Dashboard -------------------------------------------------------
  http.get('/api/v1/admin/dashboard', ({ request }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const raw = new URL(request.url).searchParams.get('period')
    const period =
      raw === null ? 30 : raw === '7' ? 7 : raw === '30' ? 30 : raw === '90' ? 90 : null

    if (period === null) {
      return validationError({ period: ['The selected period must be 7, 30, or 90.'] })
    }

    return HttpResponse.json({ data: buildDashboard(period) })
  }),

  // Admin: Categories ------------------------------------------------------
  http.get('/api/v1/admin/categories', ({ request }) => {
    const denied = requireAdmin()
    if (denied) return denied

    return HttpResponse.json(adminCategoriesPage(new URL(request.url)))
  }),

  http.post('/api/v1/admin/categories', async ({ request }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const body = await readBody(request)
    const result = validateCategoryBody(body)

    if (!result.ok) {
      return validationError(result.errors)
    }

    const category: Category = {
      id: mockState.nextCategoryId++,
      name: result.data.name,
      slug: uniqueSlug(
        result.data.name,
        mockState.categories.map((candidate) => candidate.slug),
      ),
      description: result.data.description,
      products_count: 0,
      created_at: MOCK_NOW,
      updated_at: MOCK_NOW,
    }

    mockState.categories.push(category)
    return HttpResponse.json({ data: categoryWithCount(category) }, { status: 201 })
  }),

  http.patch('/api/v1/admin/categories/:category', async ({ request, params }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const categoryId = Number(String(params.category))
    const category = mockState.categories.find((candidate) => candidate.id === categoryId)

    if (!category) {
      return jsonError(404, 'Category not found.', 'not_found')
    }

    const body = await readBody(request)
    const result = validateCategoryBody(body, category)

    if (!result.ok) {
      return validationError(result.errors)
    }

    category.name = result.data.name
    category.description = result.data.description
    category.updated_at = MOCK_NOW

    for (const product of mockState.products) {
      if (product.category.id === category.id) {
        product.category = { id: category.id, name: category.name, slug: category.slug }
      }
    }

    return HttpResponse.json({ data: categoryWithCount(category) })
  }),

  http.delete('/api/v1/admin/categories/:category', ({ params }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const categoryId = Number(String(params.category))
    const index = mockState.categories.findIndex((candidate) => candidate.id === categoryId)

    if (index === -1) {
      return jsonError(404, 'Category not found.', 'not_found')
    }

    if (mockState.products.some((product) => product.category.id === categoryId)) {
      return jsonError(
        409,
        'This category cannot be deleted while products still reference it.',
        'category_in_use',
      )
    }

    mockState.categories.splice(index, 1)
    return new HttpResponse(null, { status: 204 })
  }),

  // Admin: Products --------------------------------------------------------
  http.get('/api/v1/admin/products', ({ request }) => {
    const denied = requireAdmin()
    if (denied) return denied

    return HttpResponse.json(adminProductsPage(new URL(request.url)))
  }),

  http.post('/api/v1/admin/products', async ({ request }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const body = await readBody(request)
    const result = validateProductBody(body)

    if (!result.ok) {
      return validationError(result.errors)
    }

    const data = result.data
    const category = mockState.categories.find((candidate) => candidate.id === data.category_id)
    const product: Product = {
      id: mockState.nextProductId++,
      name: data.name,
      slug: uniqueSlug(
        data.name,
        mockState.products.map((candidate) => candidate.slug),
      ),
      sku: data.sku,
      description: data.description,
      price_cents: data.price_cents,
      compare_at_price_cents: data.compare_at_price_cents,
      discount_percentage: null,
      currency: 'USD',
      stock_quantity: data.stock_quantity,
      in_stock: data.stock_quantity > 0,
      is_active: data.is_active,
      is_featured: data.is_featured,
      category: category
        ? { id: category.id, name: category.name, slug: category.slug }
        : { id: data.category_id, name: '', slug: '' },
      images: [],
      primary_image_url: null,
      created_at: MOCK_NOW,
      updated_at: MOCK_NOW,
    }

    mockState.products.push(product)
    return HttpResponse.json({ data: productResource(product) }, { status: 201 })
  }),

  http.get('/api/v1/admin/products/:product', ({ params }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const product = findProduct(String(params.product))

    if (!product) {
      return jsonError(404, 'Product not found.', 'not_found')
    }

    return HttpResponse.json({ data: productResource(product) })
  }),

  http.patch('/api/v1/admin/products/:product', async ({ request, params }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const product = findProduct(String(params.product))

    if (!product) {
      return jsonError(404, 'Product not found.', 'not_found')
    }

    const body = await readBody(request)
    const result = validateProductBody(body, product)

    if (!result.ok) {
      return validationError(result.errors)
    }

    const data = result.data
    product.name = data.name
    product.sku = data.sku
    product.description = data.description
    product.price_cents = data.price_cents
    product.compare_at_price_cents = data.compare_at_price_cents
    product.stock_quantity = data.stock_quantity
    product.is_active = data.is_active
    product.is_featured = data.is_featured
    const category = mockState.categories.find((candidate) => candidate.id === data.category_id)
    product.category = category
      ? { id: category.id, name: category.name, slug: category.slug }
      : { id: data.category_id, name: '', slug: '' }
    product.updated_at = MOCK_NOW

    return HttpResponse.json({ data: productResource(product) })
  }),

  http.delete('/api/v1/admin/products/:product', ({ params }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const productId = Number(String(params.product))
    const index = mockState.products.findIndex((candidate) => candidate.id === productId)

    if (index === -1) {
      return jsonError(404, 'Product not found.', 'not_found')
    }

    mockState.products.splice(index, 1)
    return new HttpResponse(null, { status: 204 })
  }),

  http.post('/api/v1/admin/products/:product/images', async ({ request, params }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const product = findProduct(String(params.product))

    if (!product) {
      return jsonError(404, 'Product not found.', 'not_found')
    }

    let form: FormData

    try {
      form = await request.formData()
    } catch {
      return validationError({ image: ['The image field must be a file.'] })
    }

    const file = form.get('image')
    const rawAlt = form.get('alt_text')

    if (file === null || typeof file === 'string') {
      return validationError({ image: ['The image field is required.'] })
    }

    if (!isFileLike(file)) {
      return validationError({ image: ['The image field must be a file.'] })
    }

    const errors: Record<string, string[]> = {}
    const type = file.type.toLowerCase()
    const extension =
      type === 'image/jpeg'
        ? 'jpg'
        : type === 'image/png'
          ? 'png'
          : type === 'image/webp'
            ? 'webp'
            : null

    if (extension === null) {
      errors.image = ['The image field must be a file of type: jpeg, png, webp.']
    } else if (file.size > 2 * 1024 * 1024) {
      errors.image = ['The image field must not be greater than 2048 kilobytes.']
    }

    let altText: string | null = null

    if (rawAlt !== null) {
      if (typeof rawAlt !== 'string') {
        errors.alt_text = ['The alt text field must be a string.']
      } else {
        const trimmed = rawAlt.trim()

        if (trimmed.length > 150) {
          errors.alt_text = ['The alt text field must not be greater than 150 characters.']
        } else {
          altText = trimmed === '' ? null : trimmed
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      return validationError(errors)
    }

    if (product.images.length >= MAX_PRODUCT_IMAGES) {
      return jsonError(
        409,
        `A product may have at most ${MAX_PRODUCT_IMAGES} images.`,
        'image_limit_reached',
      )
    }

    const imageId = mockState.nextImageId++
    const image: ProductImage = {
      id: imageId,
      url: `/storage/products/mock-${imageId}.${extension}`,
      alt_text: altText,
      sort_order:
        product.images.length === 0
          ? 0
          : Math.max(...product.images.map((candidate) => candidate.sort_order)) + 1,
    }

    product.images.push(image)
    product.updated_at = MOCK_NOW

    return HttpResponse.json({ data: cloneFixture(image) }, { status: 201 })
  }),

  http.delete('/api/v1/admin/products/:product/images/:image', ({ params }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const product = findProduct(String(params.product))

    if (!product) {
      return jsonError(404, 'Product not found.', 'not_found')
    }

    const imageId = Number(String(params.image))
    const index = product.images.findIndex((candidate) => candidate.id === imageId)

    if (index === -1) {
      return jsonError(404, 'Product image not found.', 'not_found')
    }

    const remaining = product.images
      .filter((candidate) => candidate.id !== imageId)
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
      .map((candidate, order) => ({ ...candidate, sort_order: order }))

    product.images = remaining
    product.updated_at = MOCK_NOW

    return new HttpResponse(null, { status: 204 })
  }),

  // Admin: Orders ----------------------------------------------------------
  http.get('/api/v1/admin/orders', ({ request }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const url = new URL(request.url)
    const errors = validateOrderDateQuery(url)

    if (Object.keys(errors).length > 0) {
      return validationError(errors)
    }

    return HttpResponse.json(adminOrdersPage(url))
  }),

  http.get('/api/v1/admin/orders/:order', ({ params }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const order = findOrder(String(params.order))

    if (!order) {
      return jsonError(404, 'Order not found.', 'not_found')
    }

    return HttpResponse.json({ data: cloneFixture(order) })
  }),

  http.patch('/api/v1/admin/orders/:order/status', async ({ request, params }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const order = findOrder(String(params.order))

    if (!order) {
      return jsonError(404, 'Order not found.', 'not_found')
    }

    const body = await readBody(request)
    const errors: Record<string, string[]> = {}
    const rawStatus = body.status
    const targetStatuses: readonly AdminOrderTargetStatus[] = [
      'processing',
      'shipped',
      'delivered',
      'cancelled',
    ]
    const targetStatus =
      typeof rawStatus === 'string' && (targetStatuses as readonly string[]).includes(rawStatus)
        ? (rawStatus as AdminOrderTargetStatus)
        : null

    if (targetStatus === null) {
      errors.status = ['The selected status is invalid.']
    }

    const rawNote = body.note
    let note = ''

    if (rawNote !== undefined && rawNote !== null) {
      if (typeof rawNote !== 'string') {
        errors.note = ['The note field must be a string.']
      } else {
        note = rawNote.trim()

        if (note.length > 500) {
          errors.note = ['The note field must not be greater than 500 characters.']
        }
      }
    }

    if (Object.keys(errors).length > 0 || targetStatus === null) {
      return validationError(errors)
    }

    const from = order.status

    if (!ORDER_TRANSITIONS[from].includes(targetStatus)) {
      return jsonError(
        409,
        `Orders cannot transition from "${from}" to "${targetStatus}".`,
        'invalid_order_transition',
      )
    }

    const now = new Date().toISOString()
    const admin = mockState.user
    const changedBy = admin ? { id: admin.id, name: admin.name } : null

    if (targetStatus === 'cancelled') {
      for (const item of order.items) {
        if (item.product_id === null) continue
        const product = mockState.products.find((candidate) => candidate.id === item.product_id)

        if (product) {
          product.stock_quantity += item.quantity
          product.in_stock = product.stock_quantity > 0
        }
      }
    }

    order.status = targetStatus

    if (targetStatus === 'delivered') {
      order.payment_status = 'paid'
    }

    order.updated_at = now
    order.status_history = [
      ...order.status_history,
      {
        id: mockState.nextHistoryId++,
        from_status: from,
        to_status: targetStatus,
        note: note === '' ? defaultOrderNote(from, targetStatus) : note,
        changed_by: changedBy,
        created_at: now,
      },
    ]

    return HttpResponse.json({ data: cloneFixture(order) })
  }),

  // Admin: Customers -------------------------------------------------------
  http.get('/api/v1/admin/customers', ({ request }) => {
    const denied = requireAdmin()
    if (denied) return denied

    return HttpResponse.json(adminCustomersPage(new URL(request.url)))
  }),

  http.get('/api/v1/admin/customers/:user', ({ params }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const customer = findCustomer(String(params.user))

    if (!customer) {
      return jsonError(404, 'Customer not found.', 'not_found')
    }

    return HttpResponse.json({ data: customerDetailFor(customer) })
  }),

  http.patch('/api/v1/admin/customers/:user', async ({ request, params }) => {
    const denied = requireAdmin()
    if (denied) return denied

    const customer = findCustomer(String(params.user))

    if (!customer) {
      return jsonError(404, 'Customer not found.', 'not_found')
    }

    const body = await readBody(request)

    if (typeof body.is_active !== 'boolean') {
      return validationError({
        is_active: ['The is active field must be true or false.'],
      })
    }

    customer.is_active = body.is_active

    return HttpResponse.json({ data: customerDetailFor(customer) })
  }),
]

// ---------------------------------------------------------------------------
// Admin helpers
// ---------------------------------------------------------------------------

type AdminOrderTargetStatus = Exclude<OrderStatus, 'pending'>

const ORDER_TRANSITIONS: Record<OrderStatus, AdminOrderTargetStatus[]> = {
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
}

interface FileLike {
  name?: string
  type: string
  size: number
  arrayBuffer: () => Promise<ArrayBuffer>
}

function isFileLike(value: unknown): value is FileLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    'size' in value &&
    'arrayBuffer' in value &&
    typeof (value as { arrayBuffer?: unknown }).arrayBuffer === 'function'
  )
}

function hasOwn(body: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key)
}

function isIntegerValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

function requireAdmin(): Response | null {
  if (!mockState.user) {
    return unauthenticated()
  }

  if (mockState.user.role !== 'admin') {
    return jsonError(403, 'This action is unauthorized.', 'forbidden')
  }

  return null
}

function validationError(errors: Record<string, string[]>) {
  return jsonError(422, 'The given data was invalid.', 'validation_failed', errors)
}

function findProduct(rawId: string): Product | undefined {
  const id = Number(rawId)
  return mockState.products.find((candidate) => candidate.id === id)
}

function findOrder(rawId: string): OrderDetail | undefined {
  const id = Number(rawId)
  return mockState.orders.find((candidate) => candidate.id === id)
}

function findCustomer(rawId: string): User | undefined {
  const id = Number(rawId)
  return mockState.customers.find((candidate) => candidate.id === id)
}

function uniqueSlug(value: string, existing: string[]): string {
  const base =
    value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  const taken = new Set(existing)
  let candidate = base
  let suffix = 2

  while (taken.has(candidate)) {
    candidate = `${base}-${suffix}`
    suffix += 1
  }

  return candidate
}

function categoryWithCount(category: Category): Category {
  return {
    ...cloneFixture(category),
    products_count: mockState.products.filter((product) => product.category.id === category.id)
      .length,
  }
}

function productResource(product: Product): Product {
  const images = [...product.images]
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
    .map((image, index) => ({ ...cloneFixture(image), sort_order: index }))
  const compareAt = product.compare_at_price_cents
  const discountPercentage =
    compareAt !== null && compareAt > product.price_cents
      ? Math.round(((compareAt - product.price_cents) / compareAt) * 100)
      : null
  const category =
    mockState.categories.find((candidate) => candidate.id === product.category.id) ??
    product.category

  return {
    ...cloneFixture(product),
    slug: product.slug,
    currency: 'USD',
    compare_at_price_cents: compareAt,
    discount_percentage: discountPercentage,
    in_stock: product.stock_quantity > 0,
    category: {
      id: product.category.id,
      name: category.name,
      slug: category.slug,
    },
    images,
    primary_image_url: images[0]?.url ?? null,
  }
}

function adminProductsPage(url: URL): PaginatedResponse<Product> {
  const params = url.searchParams
  const search = params.get('search')?.trim().toLowerCase() ?? ''
  const categoryId = integerQuery(params.get('category_id'), 0)
  const status = params.get('status') ?? 'all'
  const stock = params.get('stock')
  const sort = params.get('sort') ?? 'newest'
  const page = Math.max(1, integerQuery(params.get('page'), 1))
  const perPage = Math.min(100, Math.max(1, integerQuery(params.get('per_page'), 20)))

  let result = [...mockState.products]

  if (search !== '') {
    result = result.filter(
      (product) =>
        product.name.toLowerCase().includes(search) || product.sku.toLowerCase().includes(search),
    )
  }

  if (categoryId > 0) {
    result = result.filter((product) => product.category.id === categoryId)
  }

  if (status === 'active') {
    result = result.filter((product) => product.is_active)
  } else if (status === 'inactive') {
    result = result.filter((product) => !product.is_active)
  }

  if (stock === 'low') {
    result = result.filter((product) => product.stock_quantity <= LOW_STOCK_THRESHOLD)
  } else if (stock === 'out') {
    result = result.filter((product) => product.stock_quantity === 0)
  }

  const byDateDesc = (a: Product, b: Product) =>
    (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id

  if (sort === 'name_asc') {
    result.sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)
  } else if (sort === 'name_desc') {
    result.sort((a, b) => b.name.localeCompare(a.name) || b.id - a.id)
  } else if (sort === 'price_asc') {
    result.sort((a, b) => a.price_cents - b.price_cents || a.id - b.id)
  } else if (sort === 'price_desc') {
    result.sort((a, b) => b.price_cents - a.price_cents || a.id - b.id)
  } else if (sort === 'stock_asc') {
    result.sort((a, b) => a.stock_quantity - b.stock_quantity || a.id - b.id)
  } else if (sort === 'stock_desc') {
    result.sort((a, b) => b.stock_quantity - a.stock_quantity || a.id - b.id)
  } else {
    result.sort(byDateDesc)
  }

  return paginated(result.map(productResource), page, perPage)
}

interface ProductValidationData {
  category_id: number
  name: string
  sku: string
  description: string
  price_cents: number
  compare_at_price_cents: number | null
  stock_quantity: number
  is_active: boolean
  is_featured: boolean
}

function validateProductBody(
  body: Record<string, unknown>,
  existing?: Product,
): { ok: true; data: ProductValidationData } | { ok: false; errors: Record<string, string[]> } {
  const errors: Record<string, string[]> = {}
  const isCreate = existing === undefined
  const has = (key: string) => hasOwn(body, key)

  let categoryId = existing?.category.id ?? 0

  if (isCreate || has('category_id')) {
    const raw = body.category_id

    if (!isIntegerValue(raw) || !mockState.categories.some((category) => category.id === raw)) {
      errors.category_id = ['The selected category is invalid.']
    } else {
      categoryId = raw
    }
  }

  let name = existing?.name ?? ''

  if (isCreate || has('name')) {
    const raw = body.name
    const trimmed = typeof raw === 'string' ? raw.trim() : ''

    if (typeof raw !== 'string' || trimmed === '') {
      errors.name = ['The name field is required.']
    } else if (trimmed.length > 160) {
      errors.name = ['The name field must not be greater than 160 characters.']
    } else {
      name = trimmed
    }
  }

  let sku = existing?.sku ?? ''

  if (isCreate || has('sku')) {
    const raw = body.sku
    const upper = typeof raw === 'string' ? raw.trim().toUpperCase() : ''

    if (typeof raw !== 'string' || upper === '') {
      errors.sku = ['The sku field is required.']
    } else if (upper.length > 64) {
      errors.sku = ['The sku field must not be greater than 64 characters.']
    } else if (!/^[A-Za-z0-9._-]+$/.test(upper)) {
      errors.sku = ['The sku field format is invalid.']
    } else if (
      mockState.products.some(
        (candidate) => candidate.id !== existing?.id && candidate.sku.toUpperCase() === upper,
      )
    ) {
      errors.sku = ['The sku has already been taken.']
    } else {
      sku = upper
    }
  }

  let description = existing?.description ?? ''

  if (isCreate || has('description')) {
    const raw = body.description
    const trimmed = typeof raw === 'string' ? raw.trim() : ''

    if (typeof raw !== 'string' || trimmed === '') {
      errors.description = ['The description field is required.']
    } else if (trimmed.length > 20000) {
      errors.description = ['The description field must not be greater than 20000 characters.']
    } else {
      description = trimmed
    }
  }

  let priceCents = existing?.price_cents ?? 0

  if (isCreate || has('price_cents')) {
    const raw = body.price_cents

    if (!isIntegerValue(raw)) {
      errors.price_cents = ['The price cents field must be an integer.']
    } else if (raw < 1 || raw > 100_000_000) {
      errors.price_cents = ['The price cents field must be between 1 and 100000000.']
    } else {
      priceCents = raw
    }
  }

  let compareAtPriceCents = existing?.compare_at_price_cents ?? null

  if (isCreate || has('compare_at_price_cents')) {
    const raw = body.compare_at_price_cents ?? null

    if (raw === null) {
      compareAtPriceCents = null
    } else if (!isIntegerValue(raw)) {
      errors.compare_at_price_cents = ['The compare at price cents field must be an integer.']
    } else if (raw < 1 || raw > 100_000_000) {
      errors.compare_at_price_cents = [
        'The compare at price cents field must be between 1 and 100000000.',
      ]
    } else {
      compareAtPriceCents = raw
    }
  }

  let stockQuantity = existing?.stock_quantity ?? 0

  if (isCreate || has('stock_quantity')) {
    const raw = body.stock_quantity

    if (!isIntegerValue(raw)) {
      errors.stock_quantity = ['The stock quantity field must be an integer.']
    } else if (raw < 0 || raw > 1_000_000) {
      errors.stock_quantity = ['The stock quantity field must be between 0 and 1000000.']
    } else {
      stockQuantity = raw
    }
  }

  let isActive = existing?.is_active ?? true

  if (has('is_active') && !(isCreate && body.is_active === undefined)) {
    if (typeof body.is_active !== 'boolean') {
      errors.is_active = ['The is active field must be true or false.']
    } else {
      isActive = body.is_active
    }
  }

  let isFeatured = existing?.is_featured ?? false

  if (has('is_featured') && !(isCreate && body.is_featured === undefined)) {
    if (typeof body.is_featured !== 'boolean') {
      errors.is_featured = ['The is featured field must be true or false.']
    } else {
      isFeatured = body.is_featured
    }
  }

  if (
    !errors.price_cents &&
    !errors.compare_at_price_cents &&
    compareAtPriceCents !== null &&
    compareAtPriceCents < priceCents
  ) {
    errors.compare_at_price_cents = [
      'The compare-at price must be greater than or equal to the price.',
    ]
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors }
  }

  return {
    ok: true,
    data: {
      category_id: categoryId,
      name,
      sku,
      description,
      price_cents: priceCents,
      compare_at_price_cents: compareAtPriceCents,
      stock_quantity: stockQuantity,
      is_active: isActive,
      is_featured: isFeatured,
    },
  }
}

interface CategoryValidationData {
  name: string
  description: string | null
}

function validateCategoryBody(
  body: Record<string, unknown>,
  existing?: Category,
): { ok: true; data: CategoryValidationData } | { ok: false; errors: Record<string, string[]> } {
  const errors: Record<string, string[]> = {}
  const isCreate = existing === undefined
  const has = (key: string) => hasOwn(body, key)
  let name = existing?.name ?? ''

  if (isCreate || has('name')) {
    const raw = body.name
    const trimmed = typeof raw === 'string' ? raw.trim() : ''

    if (typeof raw !== 'string' || trimmed === '') {
      errors.name = ['The name field is required.']
    } else if (trimmed.length > 100) {
      errors.name = ['The name field must not be greater than 100 characters.']
    } else if (
      mockState.categories.some(
        (candidate) =>
          candidate.id !== existing?.id && candidate.name.toLowerCase() === trimmed.toLowerCase(),
      )
    ) {
      errors.name = ['The name has already been taken.']
    } else {
      name = trimmed
    }
  }

  let description = existing?.description ?? null

  if (isCreate || has('description')) {
    const raw = body.description ?? null

    if (raw === null) {
      description = null
    } else if (typeof raw !== 'string') {
      errors.description = ['The description field must be a string.']
    } else {
      const trimmed = raw.trim()

      if (trimmed.length > 2000) {
        errors.description = ['The description field must not be greater than 2000 characters.']
      } else {
        description = trimmed === '' ? null : trimmed
      }
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors }
  }

  return { ok: true, data: { name, description } }
}

function adminCategoriesPage(url: URL): PaginatedResponse<Category> {
  const params = url.searchParams
  const search = params.get('search')?.trim().toLowerCase() ?? ''
  const sort = params.get('sort') ?? 'name_asc'
  const page = Math.max(1, integerQuery(params.get('page'), 1))
  const perPage = Math.min(100, Math.max(1, integerQuery(params.get('per_page'), 20)))

  let result = [...mockState.categories]

  if (search !== '') {
    result = result.filter((category) => category.name.toLowerCase().includes(search))
  }

  if (sort === 'name_desc') {
    result.sort((a, b) => b.name.localeCompare(a.name) || b.id - a.id)
  } else if (sort === 'newest') {
    result.sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id)
  } else {
    result.sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)
  }

  return paginated(result.map(categoryWithCount), page, perPage)
}

function isoDaysBefore(endDate: string, days: number): string {
  const [year, month, day] = endDate.split('-').map(Number)
  const timestamp = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1) - days * 86_400_000
  return new Date(timestamp).toISOString().slice(0, 10)
}

function buildDashboard(period: number): DashboardMetrics {
  const start = isoDaysBefore(MOCK_TODAY, period - 1)
  const inRange = (date: string) => date >= start && date <= MOCK_TODAY
  const periodOrders = mockState.orders.filter(
    (order) => order.status !== 'cancelled' && inRange(order.placed_at.slice(0, 10)),
  )
  const revenueCents = periodOrders.reduce((sum, order) => sum + order.total_cents, 0)
  const ordersCount = periodOrders.length
  const revenueByDate = new Map<string, { revenue: number; orders: number }>()

  for (const order of periodOrders) {
    const date = order.placed_at.slice(0, 10)
    const bucket = revenueByDate.get(date) ?? { revenue: 0, orders: 0 }
    bucket.revenue += order.total_cents
    bucket.orders += 1
    revenueByDate.set(date, bucket)
  }

  const salesSeries: DashboardSalesPoint[] = Array.from({ length: period }, (_, index) => {
    const date = isoDaysBefore(MOCK_TODAY, period - 1 - index)
    const bucket = revenueByDate.get(date)
    return {
      date,
      revenue_cents: bucket?.revenue ?? 0,
      orders_count: bucket?.orders ?? 0,
    }
  })

  const topAggregate = new Map<string, DashboardTopProduct>()

  for (const order of periodOrders) {
    for (const item of order.items) {
      const key = `${item.product_id ?? 'deleted'}|${item.name}|${item.sku}`
      const entry = topAggregate.get(key) ?? {
        product_id: item.product_id,
        name: item.name,
        sku: item.sku,
        units_sold: 0,
        revenue_cents: 0,
      }
      entry.units_sold += item.quantity
      entry.revenue_cents += item.line_total_cents
      topAggregate.set(key, entry)
    }
  }

  const topProducts = [...topAggregate.values()]
    .sort(
      (a, b) =>
        b.units_sold - a.units_sold ||
        b.revenue_cents - a.revenue_cents ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 5)

  const recentOrders: DashboardRecentOrder[] = [...mockState.orders]
    .sort((a, b) => b.placed_at.localeCompare(a.placed_at) || b.id - a.id)
    .slice(0, 5)
    .map((order) => ({
      id: order.id,
      order_number: order.order_number,
      customer_name: order.customer.name,
      status: order.status,
      payment_status: order.payment_status,
      total_cents: order.total_cents,
      placed_at: order.placed_at,
    }))

  const activeLowStock = mockState.products.filter(
    (product) => product.is_active && product.stock_quantity <= LOW_STOCK_THRESHOLD,
  )
  const lowStock: DashboardLowStockProduct[] = [...activeLowStock]
    .sort(
      (a, b) => a.stock_quantity - b.stock_quantity || a.name.localeCompare(b.name) || a.id - b.id,
    )
    .slice(0, 5)
    .map((product) => ({
      id: product.id,
      name: product.name,
      sku: product.sku,
      stock_quantity: product.stock_quantity,
      threshold: LOW_STOCK_THRESHOLD,
    }))

  return {
    period,
    currency: 'USD',
    generated_at: MOCK_NOW,
    summary: {
      revenue_cents: revenueCents,
      orders_count: ordersCount,
      average_order_value_cents: ordersCount > 0 ? Math.round(revenueCents / ordersCount) : 0,
      pending_orders_count: mockState.orders.filter((order) => order.status === 'pending').length,
      customers_count: mockState.customers.length,
      low_stock_products_count: activeLowStock.length,
    },
    sales_series: salesSeries,
    recent_orders: recentOrders,
    top_products: topProducts,
    low_stock: lowStock,
  }
}

function isIsoDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const [year, month, day] = value.split('-').map(Number)

  if (year === undefined || month === undefined || day === undefined) {
    return false
  }

  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

function validateOrderDateQuery(url: URL): Record<string, string[]> {
  const errors: Record<string, string[]> = {}
  const from = url.searchParams.get('from')
  const to = url.searchParams.get('to')

  if (from !== null && from !== '' && !isIsoDateString(from)) {
    errors.from = ['The from field must match the format Y-m-d.']
  }

  if (to !== null && to !== '' && !isIsoDateString(to)) {
    errors.to = ['The to field must match the format Y-m-d.']
  }

  if (
    Object.keys(errors).length === 0 &&
    from !== null &&
    from !== '' &&
    to !== null &&
    to !== '' &&
    to < from
  ) {
    errors.to = ['The to field must be a date after or equal to from.']
  }

  return errors
}

function adminOrdersPage(url: URL): PaginatedResponse<OrderSummary> {
  const params = url.searchParams
  const search = params.get('search')?.trim().toLowerCase() ?? ''
  const status = params.get('status')
  const paymentStatus = params.get('payment_status')
  const from = params.get('from') || null
  const to = params.get('to') || null
  const sort = params.get('sort') ?? 'newest'
  const page = Math.max(1, integerQuery(params.get('page'), 1))
  const perPage = Math.min(100, Math.max(1, integerQuery(params.get('per_page'), 20)))

  let result = [...mockState.orders]

  if (search !== '') {
    result = result.filter(
      (order) =>
        order.order_number.toLowerCase().includes(search) ||
        order.customer.name.toLowerCase().includes(search) ||
        order.customer.email.toLowerCase().includes(search),
    )
  }

  if (status) {
    result = result.filter((order) => order.status === status)
  }

  if (paymentStatus) {
    result = result.filter((order) => order.payment_status === paymentStatus)
  }

  if (from) {
    result = result.filter((order) => order.placed_at.slice(0, 10) >= from)
  }

  if (to) {
    result = result.filter((order) => order.placed_at.slice(0, 10) <= to)
  }

  if (sort === 'oldest') {
    result.sort((a, b) => a.placed_at.localeCompare(b.placed_at) || a.id - b.id)
  } else if (sort === 'total_desc') {
    result.sort((a, b) => b.total_cents - a.total_cents || b.id - a.id)
  } else if (sort === 'total_asc') {
    result.sort((a, b) => a.total_cents - b.total_cents || a.id - b.id)
  } else {
    result.sort((a, b) => b.placed_at.localeCompare(a.placed_at) || b.id - a.id)
  }

  return paginated(
    result.map((order) => cloneFixture(toOrderSummary(order))),
    page,
    perPage,
  )
}

function defaultOrderNote(from: OrderStatus, to: AdminOrderTargetStatus): string {
  if (from === 'pending' && to === 'processing') return 'Order accepted for fulfillment'
  if (from === 'processing' && to === 'shipped') return 'Order handed to carrier'
  if (from === 'shipped' && to === 'delivered') return 'Order delivered and payment collected'
  if (to === 'cancelled') return 'Order cancelled by administrator'
  return `Order status changed to ${to}`
}

function customerStats(customer: User): {
  orders_count: number
  total_spent_cents: number
  last_order_at: string | null
} {
  const relevant = mockState.orders.filter(
    (order) => order.customer.id === customer.id && order.status !== 'cancelled',
  )
  const lastOrderAt = relevant.reduce<string | null>(
    (latest, order) => (!latest || order.placed_at > latest ? order.placed_at : latest),
    null,
  )

  return {
    orders_count: relevant.length,
    total_spent_cents: relevant.reduce((sum, order) => sum + order.total_cents, 0),
    last_order_at: lastOrderAt,
  }
}

function customerSummaryFor(customer: User): CustomerSummary {
  return {
    id: customer.id,
    name: customer.name,
    email: customer.email,
    is_active: customer.is_active,
    created_at: customer.created_at,
    ...customerStats(customer),
  }
}

function customerDetailFor(customer: User): CustomerDetail {
  const recentOrders = mockState.orders
    .filter((order) => order.customer.id === customer.id)
    .sort((a, b) => b.placed_at.localeCompare(a.placed_at) || b.id - a.id)
    .slice(0, 5)
    .map((order) => cloneFixture(toOrderSummary(order)))

  return {
    ...customerSummaryFor(customer),
    recent_orders: recentOrders,
  }
}

function adminCustomersPage(url: URL): PaginatedResponse<CustomerSummary> {
  const params = url.searchParams
  const search = params.get('search')?.trim().toLowerCase() ?? ''
  const status = params.get('status')
  const sort = params.get('sort') ?? 'newest'
  const page = Math.max(1, integerQuery(params.get('page'), 1))
  const perPage = Math.min(100, Math.max(1, integerQuery(params.get('per_page'), 20)))

  let result = [...mockState.customers]

  if (search !== '') {
    result = result.filter(
      (customer) =>
        customer.name.toLowerCase().includes(search) ||
        customer.email.toLowerCase().includes(search),
    )
  }

  if (status === 'active') {
    result = result.filter((customer) => customer.is_active)
  } else if (status === 'inactive') {
    result = result.filter((customer) => !customer.is_active)
  }

  if (sort === 'name_asc') {
    result.sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)
  } else if (sort === 'name_desc') {
    result.sort((a, b) => b.name.localeCompare(a.name) || b.id - a.id)
  } else {
    result.sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id)
  }

  return paginated(result.map(customerSummaryFor), page, perPage)
}
