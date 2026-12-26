import type {
  Cart,
  CartItem,
  CartProduct,
  Category,
  OrderDetail,
  OrderItem,
  OrderSummary,
  Product,
  User,
} from '../lib/types'

export const freeShippingThresholdCents = 10_000
export const flatShippingCents = 800

export const customerUser: User = {
  id: 2,
  name: 'Maya Collins',
  email: 'customer@veyra.test',
  role: 'customer',
  is_active: true,
  created_at: '2026-01-15T09:00:00.000Z',
}

export const disabledCustomerUser: User = {
  id: 3,
  name: 'Elliot Ward',
  email: 'disabled@veyra.test',
  role: 'customer',
  is_active: false,
  created_at: '2026-01-20T11:30:00.000Z',
}

export const customersFixture: User[] = [customerUser, disabledCustomerUser]

export const adminUser: User = {
  id: 1,
  name: 'Veyra Admin',
  email: 'admin@veyra.test',
  role: 'admin',
  is_active: true,
  created_at: '2026-01-10T09:00:00.000Z',
}

export const categoriesFixture: Category[] = [
  {
    id: 1,
    name: 'Accessories',
    slug: 'accessories',
    description: 'Small useful things for carrying and keeping.',
    products_count: 1,
    created_at: '2026-01-10T09:00:00.000Z',
    updated_at: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 2,
    name: 'Home Textiles',
    slug: 'home-textiles',
    description: 'Soft layers for slower evenings.',
    products_count: 2,
    created_at: '2026-01-10T09:00:00.000Z',
    updated_at: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 3,
    name: 'Kitchen & Dining',
    slug: 'kitchen-dining',
    description: 'Everyday pieces for the table.',
    products_count: 1,
    created_at: '2026-01-10T09:00:00.000Z',
    updated_at: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 4,
    name: 'Lighting',
    slug: 'lighting',
    description: 'Warm light for quiet corners.',
    products_count: 1,
    created_at: '2026-01-10T09:00:00.000Z',
    updated_at: '2026-01-10T09:00:00.000Z',
  },
  {
    id: 5,
    name: 'Workspace',
    slug: 'workspace',
    description: 'Desk companions that earn their place.',
    products_count: 1,
    created_at: '2026-01-10T09:00:00.000Z',
    updated_at: '2026-01-10T09:00:00.000Z',
  },
]

const categoryRefs = {
  accessories: { id: 1, name: 'Accessories', slug: 'accessories' },
  homeTextiles: { id: 2, name: 'Home Textiles', slug: 'home-textiles' },
  kitchen: { id: 3, name: 'Kitchen & Dining', slug: 'kitchen-dining' },
  lighting: { id: 4, name: 'Lighting', slug: 'lighting' },
  workspace: { id: 5, name: 'Workspace', slug: 'workspace' },
} as const

function makeProduct(
  overrides: Partial<Product> & Pick<Product, 'id' | 'name' | 'slug' | 'sku'>,
): Product {
  return {
    description: 'A considered everyday piece from the Veyra collection.',
    price_cents: 4_000,
    compare_at_price_cents: null,
    discount_percentage: null,
    currency: 'USD',
    stock_quantity: 20,
    in_stock: true,
    is_active: true,
    is_featured: false,
    category: categoryRefs.accessories,
    images: [],
    primary_image_url: null,
    created_at: '2026-02-01T10:00:00.000Z',
    updated_at: '2026-02-01T10:00:00.000Z',
    ...overrides,
  }
}

export const ariaDeskLamp: Product = makeProduct({
  id: 1,
  name: 'Aria Desk Lamp',
  slug: 'aria-desk-lamp',
  sku: 'VY-LGT-001',
  description:
    'A warm, low-glare desk lamp with a weighted brass base and a softly diffused shade — made for late pages and early mornings.',
  price_cents: 12_900,
  compare_at_price_cents: 15_900,
  discount_percentage: 19,
  stock_quantity: 12,
  is_featured: true,
  category: categoryRefs.lighting,
})

export const folioLeatherNotebook: Product = makeProduct({
  id: 2,
  name: 'Folio Leather Notebook',
  slug: 'folio-leather-notebook',
  sku: 'VY-WRK-001',
  description:
    'A lay-flat notebook wrapped in vegetable-tanned leather that softens and darkens with daily use.',
  price_cents: 4_800,
  stock_quantity: 20,
  is_featured: true,
  category: categoryRefs.workspace,
})

export const terraStonewareMug: Product = makeProduct({
  id: 3,
  name: 'Terra Stoneware Mug',
  slug: 'terra-stoneware-mug',
  sku: 'VY-KIT-001',
  description: 'A hand-glazed stoneware mug with a generous handle and a satisfying weight.',
  price_cents: 2_800,
  stock_quantity: 30,
  is_featured: true,
  category: categoryRefs.kitchen,
})

export const linenThrow: Product = makeProduct({
  id: 4,
  name: 'Linen Throw',
  slug: 'linen-throw',
  sku: 'VY-TXT-001',
  description:
    'Stonewashed linen with a soft, lived-in drape for the end of the sofa or a reading chair.',
  price_cents: 8_900,
  stock_quantity: 3,
  category: categoryRefs.homeTextiles,
})

export const canvasMarketTote: Product = makeProduct({
  id: 5,
  name: 'Canvas Market Tote',
  slug: 'canvas-market-tote',
  sku: 'VY-ACC-001',
  description:
    'A sturdy everyday tote in heavy cotton canvas with interior pockets and long handles.',
  price_cents: 4_200,
  stock_quantity: 15,
  category: categoryRefs.accessories,
})

export const wovenFloorCushion: Product = makeProduct({
  id: 6,
  name: 'Woven Floor Cushion',
  slug: 'woven-floor-cushion',
  sku: 'VY-TXT-002',
  description: 'A low woven cushion for extra seating and slow afternoons.',
  price_cents: 7_400,
  stock_quantity: 0,
  in_stock: false,
  category: categoryRefs.homeTextiles,
})

export const productsFixture: Product[] = [
  ariaDeskLamp,
  folioLeatherNotebook,
  terraStonewareMug,
  linenThrow,
  canvasMarketTote,
  wovenFloorCushion,
]

export interface CartLineInput {
  id?: number
  product: Product
  quantity: number
  available?: boolean
  issue?: string | null
}

function toCartProduct(product: Product): CartProduct {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    price_cents: product.price_cents,
    compare_at_price_cents: product.compare_at_price_cents,
    stock_quantity: product.stock_quantity,
    is_active: product.is_active,
    primary_image_url: product.primary_image_url,
  }
}

function shippingFor(subtotalCents: number): number {
  if (subtotalCents <= 0) {
    return 0
  }

  return subtotalCents >= freeShippingThresholdCents ? 0 : flatShippingCents
}

export function buildCart(lines: CartLineInput[], overrides: Partial<Cart> = {}): Cart {
  let subtotal = 0
  let hasUnavailable = false
  let totalQuantity = 0

  const items: CartItem[] = lines.map((line, index) => {
    const product = line.product
    const computedAvailable = product.is_active && product.stock_quantity >= line.quantity
    const available = line.available ?? computedAvailable

    let issue = line.issue ?? null

    if (!available && issue === null) {
      if (!product.is_active) {
        issue = `"${product.name}" is no longer available.`
      } else if (product.stock_quantity <= 0) {
        issue = `"${product.name}" is out of stock.`
      } else {
        issue = `Only ${product.stock_quantity} units of "${product.name}" are available.`
      }
    }

    const lineTotal = product.price_cents * line.quantity

    if (available) {
      subtotal += lineTotal
    } else {
      hasUnavailable = true
    }

    totalQuantity += line.quantity

    return {
      id: line.id ?? index + 1,
      quantity: line.quantity,
      unit_price_cents: product.price_cents,
      line_total_cents: lineTotal,
      available,
      issue,
      product: toCartProduct(product),
    }
  })

  const shipping = shippingFor(subtotal)

  return {
    id: 1,
    items,
    line_count: items.length,
    total_quantity: totalQuantity,
    has_unavailable_items: hasUnavailable,
    subtotal_cents: subtotal,
    shipping_total_cents: shipping,
    total_cents: subtotal + shipping,
    free_shipping_threshold_cents: freeShippingThresholdCents,
    currency: 'USD',
    ...overrides,
  }
}

export function buildEmptyCart(overrides: Partial<Cart> = {}): Cart {
  return buildCart([], overrides)
}

export function buildDemoCart(): Cart {
  return buildCart([
    { id: 1, product: ariaDeskLamp, quantity: 1 },
    { id: 2, product: canvasMarketTote, quantity: 2 },
  ])
}

function makeOrderItem(id: number, product: Product, quantity: number): OrderItem {
  return {
    id,
    product_id: product.id,
    name: product.name,
    sku: product.sku,
    image_url: product.primary_image_url,
    unit_price_cents: product.price_cents,
    quantity,
    line_total_cents: product.price_cents * quantity,
  }
}

const demoShipping = {
  name: 'Maya Collins',
  phone: '+1 555 014 2020',
  address_line1: '24 Mercer Street',
  address_line2: 'Apt 4B',
  city: 'Portland',
  state: 'Oregon',
  postal_code: '97204',
  country: 'US',
}

export const pendingOrderFixture: OrderDetail = {
  id: 101,
  order_number: 'VY-01J9DEMOORDER0000000001',
  status: 'pending',
  payment_status: 'pending',
  payment_method: 'cod',
  customer: { id: customerUser.id, name: customerUser.name, email: customerUser.email },
  subtotal_cents: 21_300,
  shipping_total_cents: 0,
  total_cents: 21_300,
  currency: 'USD',
  total_quantity: 3,
  placed_at: '2026-05-10T14:30:00.000Z',
  shipping: demoShipping,
  customer_note: 'Leave with the front desk if I am out.',
  items: [makeOrderItem(1, ariaDeskLamp, 1), makeOrderItem(2, canvasMarketTote, 2)],
  created_at: '2026-05-10T14:30:00.000Z',
  updated_at: '2026-05-10T14:30:00.000Z',
  status_history: [
    {
      id: 1,
      from_status: null,
      to_status: 'pending',
      note: 'Order placed',
      changed_by: { id: customerUser.id, name: customerUser.name },
      created_at: '2026-05-10T14:30:00.000Z',
    },
  ],
}

export const processingOrderFixture: OrderDetail = {
  id: 102,
  order_number: 'VY-01J9DEMOORDER0000000002',
  status: 'processing',
  payment_status: 'pending',
  payment_method: 'cod',
  customer: { id: customerUser.id, name: customerUser.name, email: customerUser.email },
  subtotal_cents: 13_700,
  shipping_total_cents: 0,
  total_cents: 13_700,
  currency: 'USD',
  total_quantity: 2,
  placed_at: '2026-05-02T09:15:00.000Z',
  shipping: { ...demoShipping, address_line2: null },
  customer_note: null,
  items: [makeOrderItem(3, folioLeatherNotebook, 1), makeOrderItem(4, linenThrow, 1)],
  created_at: '2026-05-02T09:15:00.000Z',
  updated_at: '2026-05-03T08:00:00.000Z',
  status_history: [
    {
      id: 2,
      from_status: null,
      to_status: 'pending',
      note: 'Order placed',
      changed_by: { id: customerUser.id, name: customerUser.name },
      created_at: '2026-05-02T09:15:00.000Z',
    },
    {
      id: 3,
      from_status: 'pending',
      to_status: 'processing',
      note: 'Order accepted for fulfillment',
      changed_by: { id: adminUser.id, name: adminUser.name },
      created_at: '2026-05-03T08:00:00.000Z',
    },
  ],
}

export const deliveredOrderFixture: OrderDetail = {
  id: 103,
  order_number: 'VY-01J9DEMOORDER0000000003',
  status: 'delivered',
  payment_status: 'paid',
  payment_method: 'cod',
  customer: { id: customerUser.id, name: customerUser.name, email: customerUser.email },
  subtotal_cents: 5_600,
  shipping_total_cents: 800,
  total_cents: 6_400,
  currency: 'USD',
  total_quantity: 2,
  placed_at: '2026-04-18T16:45:00.000Z',
  shipping: demoShipping,
  customer_note: null,
  items: [makeOrderItem(5, terraStonewareMug, 2)],
  created_at: '2026-04-18T16:45:00.000Z',
  updated_at: '2026-04-22T11:20:00.000Z',
  status_history: [
    {
      id: 4,
      from_status: null,
      to_status: 'pending',
      note: 'Order placed',
      changed_by: { id: customerUser.id, name: customerUser.name },
      created_at: '2026-04-18T16:45:00.000Z',
    },
    {
      id: 5,
      from_status: 'pending',
      to_status: 'processing',
      note: 'Order accepted for fulfillment',
      changed_by: { id: adminUser.id, name: adminUser.name },
      created_at: '2026-04-19T09:00:00.000Z',
    },
    {
      id: 6,
      from_status: 'processing',
      to_status: 'shipped',
      note: 'Order handed to carrier',
      changed_by: { id: adminUser.id, name: adminUser.name },
      created_at: '2026-04-20T10:30:00.000Z',
    },
    {
      id: 7,
      from_status: 'shipped',
      to_status: 'delivered',
      note: 'Order delivered and payment collected',
      changed_by: { id: adminUser.id, name: adminUser.name },
      created_at: '2026-04-22T11:20:00.000Z',
    },
  ],
}

export function cloneFixture<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function toOrderSummary(order: OrderDetail | OrderSummary): OrderSummary {
  return {
    id: order.id,
    order_number: order.order_number,
    status: order.status,
    payment_status: order.payment_status,
    payment_method: order.payment_method,
    customer: order.customer,
    subtotal_cents: order.subtotal_cents,
    shipping_total_cents: order.shipping_total_cents,
    total_cents: order.total_cents,
    currency: order.currency,
    total_quantity: order.total_quantity,
    placed_at: order.placed_at,
  }
}
