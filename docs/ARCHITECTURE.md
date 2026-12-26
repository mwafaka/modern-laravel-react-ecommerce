# Architecture

This document describes how Veyra is structured, why the main decisions were made, and the rules contributors should follow so the implementation stays consistent across phases.

Related documents:

- [`DATABASE.md`](DATABASE.md) — schema, relationships, constraints, transactions
- [`API_CONVENTIONS.md`](API_CONVENTIONS.md) — REST contract, auth flow, errors, endpoint catalog
- [`ROADMAP.md`](ROADMAP.md) — phased delivery plan

---

## 1. Purpose and scope

Veyra is a single-store e-commerce platform with two user experiences:

1. **Storefront** for customers to discover products, manage a persistent cart, check out, and review orders.
2. **Admin dashboard** for administrators to monitor sales and inventory, manage products and categories, process orders, and manage customer access.

### In scope

- Cookie-authenticated SPA + versioned REST API
- Catalog, categories, product images, search, filtering, sorting, pagination
- Persistent carts and transactional checkout
- Order lifecycle, status history, cancellation with stock restoration
- Customer management (view, activate/deactivate)
- Sales, revenue, and inventory reporting for administrators
- OpenAPI 3.1 documentation, automated tests, Dockerized development and production, CI/CD

### Deliberate non-goals

| Not included | Reason / extension path |
| --- | --- |
| Online payment gateway | Avoids external credentials and webhook infrastructure in a portfolio build. Orders use cash on delivery; `payment_method` and `payment_status` are modeled so a gateway can be added. |
| Email delivery | No verification or password-reset flow is required. Mail configuration stays untouched; notifications can be added later. |
| Multi-currency, tax engine | All money is USD in integer cents. A currency/tax layer would touch pricing and order totals and is intentionally out of scope. |
| Reviews, wishlists, coupons, variants | Valuable extensions, but not required for the core commerce loop. The schema leaves room for product variants later. |
| Guest checkout / guest carts | Cart persistence and order history are account-based. Cart, checkout, and account routes require authentication. |
| Microservices, event sourcing, CQRS | A modular monolith gives strong transactional guarantees for inventory with far less operational overhead. |
| Redis, queues, search engine | No asynchronous workload exists yet. Database-backed sessions/cache are sufficient; services are the seam if background jobs are added. |
| Multi-language / multi-region | UI copy is English and timestamps are stored in UTC, displayed in the browser's locale. |

---

## 2. System context

```mermaid
flowchart LR
    visitor["Customer / Admin"] -->|HTTPS| spa["React SPA"]
    spa -->|"REST /api/v1 + Sanctum session cookie + CSRF"| api["Laravel API"]
    api --> db[("MySQL 8.4")]
    api --> files["Uploaded product images"]
```

- **React SPA** renders both storefront and admin experiences. It holds no business rules that affect money or permissions.
- **Laravel API** is the only component that talks to MySQL or the filesystem. It owns authentication, authorization, pricing, stock, and order state.
- **MySQL** stores all relational data, including sessions and cache, so no additional infrastructure service is needed.
- **Image storage** is Laravel's `public` disk. Files are served through `/storage/...` and are never executed.

---

## 3. Key architectural decisions

| # | Decision | Rationale | Trade-off accepted |
| --- | --- | --- | --- |
| AD-1 | **Monorepo with two deployables** (`backend/`, `frontend/`) | One pull request can change API and UI together; independent builds keep deploy artifacts separate. | CI runs two toolchains. |
| AD-2 | **Pragmatic layered modular monolith** | Laravel conventions plus business-capability folders keep the codebase approachable and testable. Strong transactional guarantees for orders and stock. | Requires discipline to keep controllers thin and services focused. |
| AD-3 | **Cookie-based Sanctum SPA authentication** | Session cookie is `HttpOnly` and protected by CSRF; no access token is stored in JavaScript or `localStorage`. | Requires CSRF bootstrap and correct stateful-domain configuration. |
| AD-4 | **Same-origin production gateway** | Nginx serves the built SPA and proxies backend paths to PHP-FPM, so production needs no CORS and cookies are first-party. | The gateway image combines frontend build output and Nginx config. |
| AD-5 | **Server-authoritative pricing and stock** | Clients send product IDs and quantities only. Totals are calculated from database rows during the request. | The UI must refetch cart/order state after mutations. |
| AD-6 | **Money as integer cents** | Eliminates floating-point rounding errors; formatting happens once at the UI boundary. | Every field name carries `_cents`; API consumers convert for display. |
| AD-7 | **Database transactions with row locks for inventory** | Prevents overselling, double checkout, and stock drift during concurrent requests. | Locks must be taken in a documented order to avoid deadlocks. |
| AD-8 | **Explicit order state machine** | Only valid transitions are possible; restocking and payment updates happen in one place. | Adding a new status requires updating the enum and tests. |
| AD-9 | **Consistent JSON envelope and error codes** | Frontend gets one predictable shape for success, validation, auth, and business errors. | Slightly more exception configuration than Laravel defaults. |
| AD-10 | **Pest, Vitest, and GitHub Actions quality gates** | Every change is checked for formatting, types, regressions, and production build viability. | CI time increases; mitigated by caching and parallel jobs. |
| AD-11 | **No repository abstraction over Eloquent** | Eloquent is already a data-mapping layer. Wrapping every model adds ceremony without practical benefit at this size. | Query logic lives in services; complex read queries can become query objects if they grow. |
| AD-12 | **Cash on delivery for the first release** | Completes the checkout and operations workflow without pretending a payment integration exists. | Revenue reporting is order-value based, not settled-cash based. |

---

## 4. Backend architecture

### 4.1 Layers and responsibilities

| Layer | Location | Owns | Must not contain |
| --- | --- | --- | --- |
| HTTP adapters | `app/Http/Controllers/Api/V1` | Receive validated input, call one service/query path, return a Resource or no-content response | Queries, transactions, business rules, authorization logic beyond calling policies |
| Input validation | `app/Http/Requests` | Shape and authorization of a single request | Business decisions such as stock availability |
| Serialization | `app/Http/Resources` | Stable response shape, formatting of enums, computed display fields | Queries that trigger N+1 loads |
| Authorization | `app/Policies`, `app/Http/Middleware` | Coarse role gates (`admin`) and per-resource abilities (`view`, `update`, `cancel`, etc.) | Business validation |
| Application services | `app/Services` | Use cases, orchestration, transactions, ownership-aware rules, domain exceptions | HTTP responses, `request()` calls, view logic |
| Domain types | `app/Enums`, `app/Exceptions` | Backed enums, transition rules, typed business failures | Infrastructure concerns |
| Persistence | `app/Models` | Relationships, casts, query scopes, small accessors | Cross-model workflows |
| Framework wiring | `bootstrap/app.php`, `app/Providers`, `routes/`, `config/` | Middleware, exception rendering, rate limiters, bindings, route registration | Business logic |

**Dependency rule:** HTTP → Services → Models/Database. Services do not depend on controllers, requests, or resources. A service may call another focused service. There are no generic base services or repository interfaces.

### 4.2 Request lifecycle

1. Nginx forwards the request to `public/index.php` through PHP-FPM.
2. Global middleware handles trusted proxies, CORS/stateful API behavior, and JSON rendering.
3. Route middleware enforces `auth:sanctum`, `active` (account not deactivated), `admin` (role check), and named rate limiters.
4. A Form Request validates input and performs request-level authorization where appropriate.
5. The controller authorizes the target resource through its policy, then delegates to a service with validated data.
6. The service executes the use case. Multi-step writes run inside `DB::transaction`; domain failures throw typed business exceptions.
7. The controller returns a Resource (or `204 No Content`).
8. Exceptions are rendered centrally into the standard error envelope. Successful responses use the standard `data` envelope.

### 4.3 Backend structure

```text
backend/
├── app/
│   ├── Enums/
│   │   ├── OrderStatus.php
│   │   ├── PaymentMethod.php
│   │   ├── PaymentStatus.php
│   │   └── UserRole.php
│   ├── Exceptions/
│   │   ├── BusinessException.php
│   │   ├── CartEmptyException.php
│   │   ├── CategoryInUseException.php
│   │   ├── ImageLimitExceededException.php
│   │   ├── InsufficientStockException.php
│   │   ├── InvalidOrderTransitionException.php
│   │   └── AccountDisabledException.php
│   ├── Http/
│   │   ├── Controllers/
│   │   │   ├── Api/V1/
│   │   │   │   ├── Auth/              # Register, Login, Logout, Me
│   │   │   │   ├── Catalog/           # ProductController, CategoryController
│   │   │   │   ├── Cart/              # CartController, CartItemController
│   │   │   │   ├── Checkout/          # CheckoutController
│   │   │   │   ├── Orders/            # OrderController, OrderCancellationController
│   │   │   │   └── Admin/             # Dashboard, Products, Images, Categories, Orders, Customers
│   │   │   └── Web/DocsController.php # /docs Swagger UI and /docs/openapi.yaml
│   │   ├── Middleware/
│   │   │   ├── EnsureAccountIsActive.php
│   │   │   └── EnsureUserIsAdmin.php
│   │   ├── Requests/
│   │   │   ├── Auth/
│   │   │   ├── Cart/
│   │   │   ├── Checkout/
│   │   │   ├── Orders/
│   │   │   └── Admin/
│   │   └── Resources/
│   │       ├── UserResource.php
│   │       ├── CategoryResource.php
│   │       ├── ProductResource.php
│   │       ├── ProductImageResource.php
│   │       ├── CartResource.php
│   │       ├── OrderResource.php
│   │       └── CustomerResource.php
│   ├── Console/Commands/
│   │   └── CreateAdminCommand.php     # app:create-admin (discovered via ->withCommands())
│   ├── Models/
│   ├── Policies/
│   ├── Providers/
│   │   └── AppServiceProvider.php     # Rate limiters, admin gate, strict model defaults
│   └── Services/
│       ├── Auth/AuthService.php
│       ├── Cart/CartService.php
│       ├── Catalog/CategoryService.php
│       ├── Catalog/ProductImageService.php
│       ├── Catalog/ProductService.php
│       ├── Checkout/CheckoutService.php
│       ├── Customers/CustomerService.php
│       ├── Dashboard/DashboardService.php
│       ├── Orders/OrderService.php
│       └── Pricing/ShippingCalculator.php
├── bootstrap/app.php                  # Middleware aliases, JSON exception rendering, route wiring
├── config/
│   ├── commerce.php                   # Currency, shipping rule, low-stock threshold
│   ├── cors.php
│   ├── sanctum.php
│   └── trustedproxy.php               # TRUSTED_PROXIES for Laravel's TrustProxies middleware
├── database/
│   ├── factories/
│   ├── migrations/
│   └── seeders/
├── public/
│   └── docs-assets/                    # Self-hosted Swagger UI CSS, JS, and license notices
├── resources/
│   └── views/docs.blade.php            # Accessible docs shell and Swagger UI bootstrap
├── routes/
│   ├── api.php                         # All /api/v1 routes (loaded under /api/v1 + Sanctum stateful middleware)
│   ├── console.php
│   └── web.php                         # /up health, /sanctum/csrf-cookie, /docs, /docs/openapi.yaml
├── tests/
│   ├── Feature/                        # Includes Docs contract and page tests
│   ├── Support/OpenApi.php             # YAML loading, $ref resolution, JSON Schema validation
│   └── Unit/
├── phpstan.neon
├── phpunit.xml                        # Fast suite: SQLite in memory
├── phpunit.mysql.xml                  # Parity suite: MySQL 8.4 (veyra_test)
└── composer.json
```

### 4.4 Service catalog

| Service | Responsibilities |
| --- | --- |
| `AuthService` | Register customer, verify credentials, reject inactive accounts, regenerate session on login, invalidate session on logout. |
| `CategoryService` | Paginated admin listing, public listing with active product counts, create, update, delete guarded by product existence. |
| `ProductService` | Public catalog queries (search, filters, sorting, pagination), admin queries, slug/SKU handling, create, update, delete. |
| `ProductImageService` | Validate/store uploaded images on the public disk, enforce the five-image limit, delete files and rows, keep cover ordering. |
| `CartService` | Get or create a user's cart, add/update/remove items, lock the cart row for mutations, compute current-price summary and availability flags. |
| `ShippingCalculator` | Single source of truth for the shipping rule used by cart preview, checkout, and tests. |
| `CheckoutService` | Place an order atomically: lock cart and products, validate stock/active state, recompute totals, create order/items/history, decrement stock, clear cart. |
| `OrderService` | List/view orders with policy scopes, validate state transitions, record history, restock on cancellation, update payment status on delivery. |
| `CustomerService` | List/search customers, customer detail with order statistics, activate/deactivate accounts. |
| `DashboardService` | Period summaries, revenue series, top products, recent orders, and low-stock lists using aggregate SQL. |

Controllers stay at roughly 5–15 lines. If a controller grows beyond orchestration and response shaping, the logic belongs in a service.

### 4.5 Error handling

All API failures use one envelope (see [`API_CONVENTIONS.md`](API_CONVENTIONS.md#5-error-envelope)):

```json
{
  "message": "One or more items are no longer available.",
  "code": "insufficient_stock",
  "errors": {
    "items": ["Only 2 units of \"Aria Desk Lamp\" are available."]
  }
}
```

- **Business exceptions** extend `BusinessException`, carry an HTTP status, machine-readable `code`, optional `errors`, and implement their own `render()` method. Services throw them; controllers never catch them.
- **Framework exceptions** are mapped in `bootstrap/app.php`: validation → `422 validation_failed`, unauthenticated → `401 unauthenticated`, unauthorized → `403 forbidden`, missing model → `404 not_found`, throttling → `429 too_many_requests`, method not allowed → `405 method_not_allowed`, CSRF mismatch → `419 csrf_token_mismatch`.
- **Unexpected exceptions** become `500 server_error` with a generic message. Details are logged with context, never returned when `APP_DEBUG=false`.

Business codes implemented: `account_disabled`, `insufficient_stock`, `cart_empty`, `invalid_order_transition`, `category_in_use`, and `image_limit_reached`.

The exception rendering lives in `bootstrap/app.php`: callbacks for `ValidationException`, `AuthenticationException`, `HttpExceptionInterface` (preserving headers such as `Retry-After`), and a fallback for unexpected `Throwable`s. Only `/api/*` or JSON-expecting requests are intercepted; non-API web errors keep Laravel's default rendering.

### 4.6 Authorization model

| Actor | Capabilities |
| --- | --- |
| Guest | Public catalog, categories, register/login, API docs, health endpoint |
| Customer | Everything a guest can do, plus cart, checkout, own order list/detail, cancel own `pending` order |
| Admin | All admin endpoints: dashboard, products, categories, images, all orders and status changes, customers; admin routes are not available to customers |
| Deactivated user | Cannot log in; active sessions are rejected by the `active` middleware on protected routes (logout remains available to clear the session) |

- Registration always assigns `role = customer`. Admin accounts are created only with `php artisan app:create-admin` (interactive, not seeded in production).
- Role checks are enforced twice where it matters: `admin` middleware on the `/admin/*` route group and policies on individual resources.
- Ownership is always checked in policies (`OrderPolicy::view`, `OrderPolicy::cancel`, `CartItemPolicy`), never inferred from a route or request body.
- Frontend route guards are UX only. Hiding a button is never treated as authorization.

### 4.7 Money, pricing, and shipping

- All prices and totals are stored and returned as integer cents (`price_cents`, `subtotal_cents`, `shipping_total_cents`, `total_cents`).
- Currency is USD (`config('commerce.currency')`). The frontend formats values with `Intl.NumberFormat`.
- Product price must be at least 1 cent. `compare_at_price_cents`, when present, must be greater than or equal to `price_cents`; it is display-only and never used in calculations.
- Shipping is a flat fee that becomes free at a configurable subtotal threshold (`config/commerce.php`): default `$8.00` shipping, free at `$100.00`. Tax is not calculated.
- Cart and checkout always use the current database price. Order items snapshot product name, SKU, unit price, and primary image path so history survives later edits or deletion.
- `ShippingCalculator` is used by both cart preview and checkout so the displayed total and charged total cannot diverge.

### 4.8 Concurrency and data integrity

Detailed table rules and lock ordering are in [`DATABASE.md`](DATABASE.md#5-transaction-boundaries). Summary:

- **Lock order:** cart row → product rows by ascending ID → (order workflows) order row → product rows by ascending ID. No workflow locks an order before a cart or a product before a cart.
- **Cart mutations** lock the user's cart row, then validate the product is active and has enough stock before writing an item.
- **Checkout** locks the cart row, then all referenced products in ascending ID order, revalidates prices/stock, writes the order snapshot, decrements stock, and clears the cart in one transaction.
- **Cancellation** locks the order row, validates the transition, restocks still-existing products in ascending ID order, writes history, and commits.
- A repeated checkout after a successful one finds an empty cart and returns `409 cart_empty`; a failed transaction rolls back completely.
- Foreign keys and unique indexes back up service checks (email, slug, SKU, cart/user, cart/product).

### 4.9 Configuration

- `config/commerce.php` is the single home for business-configurable values: currency, shipping flat rate, free-shipping threshold, low-stock threshold, maximum product images.
- `TRUSTED_PROXIES` (`config/trustedproxy.php`) configures Laravel's built-in `TrustProxies` middleware for comma-separated proxy IPs or `*`. Development leaves it unset; `compose.prod.yaml` sets `*` because PHP-FPM is reachable only through the gateway on an internal Docker network.
- Secrets and environment-specific values come from `.env` only. `.env.example` files contain placeholders and safe local defaults; real `.env` files are git-ignored.
- Time is stored in UTC (`APP_TIMEZONE=UTC`) and serialized as ISO-8601. The frontend localizes dates for display. Dashboard grouping uses UTC calendar days.

---

## 5. Frontend architecture

### 5.1 Principles

- **Feature-sliced:** code that changes together lives together under `src/features/<domain>/`.
- **Server state is not global client state:** TanStack Query owns all API data. There is no Redux-style store.
- **Strict TypeScript:** `strict` mode, no `any`, explicit API types, `unknown` at catch boundaries with small type guards.
- **Accessible by default:** semantic HTML, labeled controls, visible focus, keyboard-operable dialogs and menus, reduced-motion support.
- **Reusable primitives, not premature frameworks:** shared `ui` components accept variants and sizes; feature components compose them.

### 5.2 Frontend structure

Both storefront and admin features are implemented. Shared primitives stay in `components/ui`, the admin shell is `components/layout/AdminLayout.tsx`, and admin-specific composition (page header, stat cards, badges, search input, switches, category modal, image manager, and sales chart) lives under `features/admin/components`.

```text
frontend/src/
├── app/
│   ├── App.tsx                        # RouterProvider
│   ├── router.tsx                     # Routes, layouts, guards, 404
│   ├── providers.tsx                  # QueryClientProvider, ToastProvider, retry policy
├── components/
│   ├── ui/                            # Button, Input, Select, Textarea, Alert, Modal,
│   │                                  # ConfirmDialog, QuantitySelector, Skeleton, Spinner,
│   │                                  # EmptyState, ErrorState, Pagination, ToastProvider
│   ├── layout/                        # StoreLayout, AdminLayout, Header, Footer, BrandMark
│   ├── order/                         # OrderStatusBadge, PaymentStatusBadge
│   └── product/                       # ProductCard, ProductGrid, ProductGridSkeleton, PriceTag,
│                                      # ProductGallery, ProductImage, ProductPlaceholder
├── features/
│   ├── auth/                          # api, hooks, schemas, Login/Register pages, guards
│   ├── products/                      # api, hooks, catalog params, catalog + detail pages
│   ├── categories/                    # public category api + hook
│   ├── cart/                          # api, hooks, CartPage
│   ├── checkout/                      # schema, api, hooks, CheckoutPage
│   ├── orders/                        # api, hooks, order history/detail pages
│   ├── home/                          # HomePage composition
│   └── admin/                         # api, hooks, params, schemas, guards
│                                      # pages/: dashboard, products, product form, categories,
│                                      #         orders, order detail, customers, customer detail
│                                      # components/: AdminPageHeader, StatCard, SalesChart,
│                                      #         AdminBadge, AdminSearchInput, AdminSwitch,
│                                      #         CategoryFormModal, ProductImagesManager
├── hooks/                             # useDebouncedValue, useDocumentTitle
├── lib/
│   ├── http.ts                        # Axios instance, credentials + CSRF bootstrap
│   ├── errors.ts                      # ApiError normalization and type guards
│   ├── format.ts                      # formatMoney(cents), formatDate, formatOrderStatus
│   ├── query-keys.ts                  # Central query key factory
│   ├── types.ts                       # Shared API response/request types
│   └── utils.ts                       # cn(), safeRedirect(), scrollToTop(), small pure helpers
├── pages/                             # NotFoundPage
├── styles/app.css                     # Tailwind import + @theme design tokens + base styles
├── test/                              # setup, stateful MSW mock backend, fixtures, render helpers
└── main.tsx
```

Each feature exposes its API functions, query/mutation hooks, Zod schemas, and pages. Cross-feature imports should target `lib/`, `components/`, or a feature's public hooks rather than reaching into another feature's internals.

### 5.3 Routing map

| Path | Access | Page |
| --- | --- | --- |
| `/` | Public | Storefront home: hero, categories, featured products |
| `/products` | Public | Catalog with search, category, price, sort, pagination (state in URL) |
| `/products/:slug` | Public | Product detail with gallery, stock state, add-to-cart |
| `/login`, `/register` | Guest only | Authentication |
| `/cart` | Authenticated | Cart |
| `/checkout` | Authenticated | Checkout form and order summary |
| `/account/orders` | Authenticated | Order history |
| `/account/orders/:id` | Authenticated, owner | Order detail and timeline |
| `/admin` | Admin | Dashboard |
| `/admin/products` | Admin | Product list |
| `/admin/products/new`, `/admin/products/:id/edit` | Admin | Product form and images |
| `/admin/categories` | Admin | Category management |
| `/admin/orders`, `/admin/orders/:id` | Admin | Order management and detail |
| `/admin/customers`, `/admin/customers/:id` | Admin | Customer management |
| `*` | Public | Not found |

- `/docs` is **not** a React Router route: Laravel serves the Swagger UI page and raw spec directly, and Vite proxies `/docs` and `/docs-assets` to the backend. The SPA footer links to `/docs` with a normal anchor so it performs a full document navigation.
- `ProtectedRoute` redirects unauthenticated users to `/login?redirect=<internal path>` and restores only validated internal paths; `GuestRoute` sends authenticated users away from `/login` and `/register`.
- `AdminRoute` requires an authenticated admin: guests are redirected to `/login?redirect=<internal path>`, while signed-in non-admins see the 403 `ForbiddenPage` rather than being sent into a redirect loop. `AdminLayout` mounts only for admins.
- Authenticated users visiting `/login` or `/register` are redirected to their default landing page.

### 5.4 State and data flow

| Concern | Mechanism |
| --- | --- |
| Current user | `useCurrentUser()` query (`GET /auth/me`); `401` resolves to `null` (guest), not an error screen |
| Catalog data | Query hooks keyed by normalized filter params; `placeholderData: keepPreviousData` for smooth pagination |
| Cart | Single `['cart']` query; mutations return the updated cart and write it into the cache; header badge derives from it |
| Auth mutations | After login/register, seed the current-user query, clear private caches, and invalidate the cart; logout clears private/admin caches and then clears the current user |
| Admin filters | Parsed and serialized by `features/admin/params.ts` into the URL; defaults omitted and invalid values ignored; dashboard period stored as `?period=7|90` (30 is the default) |
| Admin mutations | Use server validation only; seed returned detail resources where available, invalidate affected admin lists, dashboard, and public catalog/order caches; `404`/`409` failures prune stale detail data |
| Form state | React Hook Form + Zod; server `errors` map to field errors, global message to a form alert |
| UI state | Local component state for dialogs, menus, and mobile nav; no global UI store |

Query defaults: one retry for network/5xx errors only, no retries for 4xx; mutations never retry by default; stale times are short for admin lists and longer for public catalog data. Query keys come from one factory so invalidation stays consistent.

### 5.5 API client and errors

- A single Axios instance uses `baseURL: '/api/v1'`, `withCredentials: true`, `withXSRFToken: true`, `Accept: application/json`, and a timeout.
- Before first-party mutations (`login`, `register`, `logout`), the client calls `GET /sanctum/csrf-cookie` once through a shared promise so concurrent calls do not duplicate bootstrapping.
- An interceptor converts every failure into a normalized `ApiError` with `status`, `code`, `message`, and `fieldErrors`. Network failures become a friendly "check your connection" error. Type guards inspect `unknown`, never `any`.
- The Axios layer does not hard-redirect on `401`; guards and query hooks decide how to react, avoiding redirect loops on the login page.

### 5.6 Design system and UX direction

The visual target is a calm, editorial storefront paired with an efficient, information-dense admin.

**Brand:** Veyra — considered objects for everyday living. The catalog is seeded with lifestyle and workspace products.

**Storefront tokens**

| Token | Value | Use |
| --- | --- | --- |
| Canvas | `#F7F5F0` | Page background (warm ivory) |
| Surface | `#FFFFFF` | Cards, drawers, inputs |
| Ink | `#171614` | Primary text |
| Muted | `#6F6A60` | Secondary text |
| Line | `#E4DFD5` | Hairline borders |
| Accent | `#1F5C4A` | Primary actions, active states (deep forest green) |
| Accent hover | `#174536` | Hover/pressed accent |
| Clay | `#B85C38` | Sale price and sparing highlights |
| Danger | `#B42318` | Destructive actions and errors |

**Admin tokens:** neutral cool-gray canvas (`#F4F5F7`), white panels, ink text, the same forest accent for primary actions, and semantic amber/red/green for order and stock states.

**Typography:** self-hosted `Fraunces` variable serif for display headings and `Manrope` variable sans for UI/body, loaded via Fontsource packages so there is no external font request. Admin views use Manrope throughout with tabular numerals for metrics.

**Layout and motion**

- Storefront uses generous whitespace, a 12-column desktop grid, editorial hero, 2-column mobile product grid, and large imagery.
- Admin uses a fixed sidebar on desktop, a slide-over navigation on mobile, and card-based stacked views on narrow screens.
- Cards use hairline borders and subtle elevation instead of heavy shadows. Corners are softly rounded (10–16px).
- Transitions are short (150–200ms) and respect `prefers-reduced-motion`.
- Touch targets are at least 44px; focus rings are always visible on keyboard navigation; color is never the only carrier of meaning (order/stock badges include text or icons).

**Mandatory states:** every data view implements skeleton loading, a recoverable error state with retry, and an illustrative empty state. Images use `loading="lazy"`, `decoding="async"`, fixed aspect ratios to avoid layout shift, and descriptive `alt` text.

### 5.7 Accessibility

- Target WCAG 2.2 AA for customer and admin flows.
- One `h1` per page, logical heading order, skip-to-content link, landmark elements (`header`, `nav`, `main`, `footer`).
- Dialogs use a focus trap, restore focus on close, close on `Escape`, and label their title.
- Form fields always have programmatic labels, `aria-describedby` for errors/hints, and error summaries where useful.
- Swagger UI at `/docs` is rendered by Laravel with accessible page landmarks, a skip link, a descriptive title, raw-spec links, and a server-rendered `<details>` endpoint index (with `h2` group headings) as an alternative reference if the embedded UI is difficult for assistive technology. The embedded page keeps one visible `h1`, hides Swagger UI's duplicate title, styles method badges and controls for AA contrast, labels the server selector, and pre-fills the required `X-XSRF-TOKEN` header for "Try it out"; a request interceptor refreshes `/sanctum/csrf-cookie` and sends the latest token on state-changing requests. The SPA footer links to `/docs` with a plain anchor so navigation leaves the React Router shell.

---

## 6. Data architecture

The full schema is in [`DATABASE.md`](DATABASE.md). In short:

```mermaid
erDiagram
    USERS ||--o| CARTS : owns
    USERS ||--o{ ORDERS : places
    USERS ||--o{ ORDER_STATUS_HISTORIES : records
    CATEGORIES ||--o{ PRODUCTS : classifies
    PRODUCTS ||--o{ PRODUCT_IMAGES : has
    PRODUCTS ||--o{ CART_ITEMS : "referenced by"
    CARTS ||--o{ CART_ITEMS : contains
    ORDERS ||--|{ ORDER_ITEMS : contains
    ORDERS ||--o{ ORDER_STATUS_HISTORIES : tracks
    PRODUCTS |o--o{ ORDER_ITEMS : "snapshotted by"
```

- **Orders and order items are immutable snapshots** of what was bought and at what price. Deleting a product nulls `order_items.product_id` but never changes order history.
- **Carts are live references.** Deleting a product removes it from open carts; prices and stock availability are always read from the product at request time.
- **Categories cannot be deleted while products reference them**, preventing silent reassignment or orphaning.
- **Soft deletes are not used.** Products delete immediately with cascading images/cart items; order history is preserved through snapshots. This keeps unique slugs/SKUs and queries simple.
- **Enums are stored as short strings**, mapped to PHP backed enums, so adding values does not require MySQL `ENUM` migrations.

---

## 7. API design summary

- Base path: `/api/v1`; Sanctum CSRF endpoint stays at `/sanctum/csrf-cookie` by framework convention.
- Resource-oriented URLs, plural nouns, standard verbs, standard status codes (`200`, `201`, `204`, `401`, `403`, `404`, `409`, `422`, `429`).
- JSON bodies only, except image upload endpoints which accept `multipart/form-data`.
- Single resources use `{ "data": ... }`; collections add `meta` and `links`; mutations that change a resource return the updated resource.
- `204 No Content` for deletes and logout.
- Validation failures return `422` with `errors` keyed by field; domain conflicts return `409` with a stable `code`.
- Pagination, filter, and sort parameters are validated; sorting is whitelisted, never raw SQL.
- Full endpoint catalog and conventions: [`API_CONVENTIONS.md`](API_CONVENTIONS.md). Authoritative OpenAPI 3.1 contract: [`openapi.yaml`](openapi.yaml), served as Swagger UI at `/docs` with the raw document at `/docs/openapi.yaml`. Contract tests in `backend/tests/Feature/Docs` keep the spec aligned with routes, Form Requests, live responses, and error envelopes.

---

## 8. Runtime and deployment topology

### 8.1 Local development

```mermaid
flowchart LR
    Browser["Browser"] -->|http://localhost:5173| Vite["frontend<br/>Node 24 + Vite dev server"]
    Vite -->|"/api, /sanctum, /storage, /up, /docs, /docs-assets"| Nginx["nginx :8080"]
    Nginx --> PHP["app<br/>PHP 8.4 FPM :9000"]
    PHP --> MySQL[("mysql :3306")]
```

- The browser talks only to Vite on port `5173`. Vite proxies `/api`, `/sanctum`, `/storage`, `/up`, `/docs`, and `/docs-assets` to Nginx while keeping the browser's `Host`/`Origin`, so cookies are first-party and development matches the production single-origin model. `SANCTUM_STATEFUL_DOMAINS` includes `localhost:5173` and `127.0.0.1:5173`.
- `app` bind-mounts `backend/` for live code changes and `docs/` read-only at `/var/www/docs`; `vendor/` and `frontend/node_modules/` live in named volumes for performance and platform consistency. The `frontend` container also mounts `docs/` at `/docs` so `npm run docs:lint` can read `../docs/openapi.yaml`.
- MySQL uses a named volume and a healthcheck; the server default is `utf8mb4` / `utf8mb4_unicode_ci`, matching Laravel's connection collation. An init script mounted into `/docker-entrypoint-initdb.d` creates the `veyra_test` database and grants the application user on a fresh volume.
- `app` and `frontend` wait for dependencies to become healthy. Commands such as `app:create-admin` live in `app/Console/Commands` and are discovered via `->withCommands()` in `bootstrap/app.php`.
- PHP (`php:8.4-fpm-alpine`, `docker/php/Dockerfile` target `development`) runs Composer, Artisan, and Pest inside the container; no host PHP install is required. The frontend container (`node:24-alpine`, `frontend/Dockerfile`) runs npm scripts.
- Nginx serves `/up`, `/sanctum`, `/api`, `/docs` (HTML), and `/docs/openapi.yaml` through Laravel/PHP-FPM, serves self-hosted Swagger UI files under `/docs-assets/` from `backend/public`, and serves `/storage/` directly from `backend/storage/app/public` via an alias (no symlink dependency on Windows bind mounts). Framework local-disk serving is disabled (`config/filesystems.php`) so there is exactly one `/storage` handler.
- A single git-ignored root `.env`, generated from `.env.example` by the setup scripts, supplies Compose interpolation and the `app` container environment. Setup (`scripts/setup.ps1` or `scripts/setup.sh`, wrapped by `make setup`) builds images, generates `APP_KEY` when missing, starts the stack with `--wait`, installs Composer dependencies, and runs migrations. Pest uses its own test `APP_KEY` in `backend/phpunit.xml`, so tests run without `.env`.
- Development services expose only what is needed: `5173` (Vite) and `8080` (API entry). MySQL is published on `127.0.0.1:3306` for optional GUI access and can be disabled.
- A `Makefile` wraps common tasks (`up`, `down`, `setup`, `migrate`, `fresh`, `test`, `lint`, `analyse`, `docs-lint`, `check`, `shell`, `logs`). `make check` runs lint, static analysis, OpenAPI lint, backend and frontend tests, typecheck, and the production build.
- **TypeScript version:** the frontend pins `typescript ~6.0.3` instead of 7.x. TypeScript 7 is the native compiler and does not expose the JavaScript compiler API that `typescript-eslint` needs; its supported peer range is `<6.1.0`. This keeps type-checked ESLint enabled and is revisited once typescript-eslint supports TypeScript 7.

### 8.2 Production

```mermaid
flowchart LR
    Browser["Browser"] -->|HTTPS 443| Edge["TLS termination<br/>host reverse proxy or load balancer"]
    Edge -->|HTTP 8080 on loopback| Gateway["gateway<br/>Nginx + built SPA + Swagger UI assets"]
    Gateway -->|"/api, /sanctum, /up, /docs, /docs/openapi.yaml via FastCGI"| PHP["app<br/>PHP-FPM + OPcache"]
    Gateway -->|/storage read-only| Volume[("shared public storage volume")]
    PHP --> Volume
    PHP --> MySQL[("mysql<br/>internal network only")]
```

- **`gateway` image** (`docker/gateway/Dockerfile`, target `production`) is built from a multi-stage Dockerfile: Node 24 runs `npm ci` and builds the React app, then Nginx serves hashed assets with immutable caching, falls back to `index.html` for SPA routes, serves the self-hosted Swagger UI assets copied from `backend/public/docs-assets` directly under `/docs-assets/`, serves uploaded files under `/storage` directly from the shared public storage volume read-only, sends `/api`, `/sanctum`, `/up`, `/docs`, and `/docs/openapi.yaml` to `app:9000` over FastCGI, answers `/healthz` itself, sets security headers (CSP, frame denial, referrer policy, `nosniff`, permissions policy), and compresses responses. `index.html` is `no-cache`; hashed Vite assets are immutable.
- **`app` image** (`docker/php/Dockerfile`, target `production`) is immutable: Composer production dependencies with `--classmap-authoritative`, tests and dev configs removed, OPcache and production PHP settings enabled (`display_errors=Off`, errors to stderr). Code is not bind-mounted or edited on the server; the image also contains `docs/openapi.yaml` at `/var/www/docs/openapi.yaml` (mounted read-only in development) and the self-hosted Swagger UI assets. `entrypoint.production.sh` rejects missing `APP_KEY` and `APP_DEBUG=true`, creates writable directories, generates `config:cache`, `route:cache`, and `view:cache` at container start from the runtime environment, fixes permissions, and execs PHP-FPM.
- **`mysql`** is reachable only on the internal (`internal: true`) Docker network and uses a named `mysql_data` volume. No port is published in production; `app` publishes no port either.
- **TLS** is terminated at a host reverse proxy (for example Nginx or Caddy with automatic certificates) or a cloud load balancer; the gateway publishes only `127.0.0.1:${APP_PORT:-8080}`. The edge forwards `Host`/`X-Forwarded-*` to the gateway, which passes them to PHP-FPM; `TRUSTED_PROXIES=*` in `compose.prod.yaml` lets Laravel honor them because the app is isolated on the internal network. Secure cookies, HSTS at the edge, and HTTPS-only public URLs are documented in `DEPLOYMENT.md`.
- **Compose hardening** (`compose.prod.yaml`): no bind mounts, every service has a healthcheck and `restart: unless-stopped`, logs use the `json-file` driver capped at 10 MB × 3 files, and required secrets are interpolated with `${VAR:?}` fail-fast checks from `.env.production`.
- **Release procedure:** pull images → run migrations as a one-off `app` command (`migrate --force`) → `up -d --no-build --wait` → verify `/up`. Config/route/view caches are generated at container start so runtime environment values are not baked into the image.
- **Secrets** are injected as environment variables from a protected `.env.production` file (mode `600`) or secret manager. `.env.production.example` documents required keys with placeholder values only; real env files are git-ignored. Demo seeding is refused in production; the first admin is created interactively with `php artisan app:create-admin`.
- **Logs** go to stderr (`LOG_CHANNEL=stderr`) for Docker log collection. Uploaded images and MySQL data are the only persistent volumes.
- **Backups:** scheduled `mysqldump --single-transaction` plus public storage volume archive, with a restore procedure, are documented in `DEPLOYMENT.md`.
- **Verification:** `scripts/smoke-prod.sh` builds/starts the isolated production stack with throwaway secrets, migrates, and checks routes, headers, and cookie/CSRF auth end to end. CI runs it against freshly built images, and the manual deploy workflow rehearses the same pull → migrate → up → probe sequence on the server.

---

## 9. Security architecture

| Area | Control |
| --- | --- |
| Authentication | Sanctum stateful SPA cookies; `HttpOnly`, `SameSite=Lax`, `Secure` in production; session regenerated on login, invalidated on logout |
| CSRF | Sanctum CSRF cookie + `X-XSRF-TOKEN` on all state-changing requests; Axios configured to send credentials |
| Authorization | `auth:sanctum` + `active` on protected routes; `admin` middleware on admin routes; policies for resource ownership and admin abilities; backend never trusts UI role checks |
| Password storage | Laravel hashed cast (bcrypt), password hashing configuration not weakened; password never serialized |
| Input validation | Form Requests for every write endpoint; query parameter validation for filters/sorts; whitelisted sort columns |
| Mass assignment | Explicit `$fillable`; role and `is_active` are never mass-assignable from registration or profile input |
| IDOR | Order, cart item, and customer access resolved through policies and scoped queries, not client-supplied ownership |
| Business logic abuse | Server-side price/stock/total computation; state machine validates status changes; stock and payment updates inside transactions |
| SQL injection | Eloquent/query builder bindings; no raw user input in `orderBy` or `select` |
| XSS | React escapes by default; no `dangerouslySetInnerHTML`; user text rendered as text; Nginx adds `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, and a Content-Security-Policy |
| File uploads | Images only (JPEG, PNG, WebP), MIME and size validation, generated filenames, stored outside executable paths, max five per product, old files deleted with records |
| Brute force / abuse | Named rate limiters: login, registration, checkout, and general API; `429` responses include retry hints |
| Enumeration | Login generic credential failure; public product detail hides inactive products as `404`; customer admin routes are admin-only |
| CORS | Only configured frontend origin; credentials allowed; Sanctum stateful domains explicitly listed; production is same-origin |
| Headers / transport | HTTPS at the edge, secure cookies, HSTS at the edge, frame denial, no MIME sniffing, referrer policy |
| Secrets | `.env` files git-ignored; examples contain placeholders; CI uses GitHub encrypted secrets; production deployed from CI/protected environment |
| Error disclosure | `APP_DEBUG=false` in production; generic 500 responses; validation details limited to safe messages |
| Dependencies | Lockfiles committed; Dependabot updates; CI builds from lockfiles; minimal dependency surface |

A dedicated review in Phase 9 checks these controls against the running production configuration and records any residual risks.

---

## 10. Testing and quality strategy

### 10.1 Backend

- **Pest 5** with `RefreshDatabase`; default test database is SQLite in-memory for fast local/CI runs (`backend/phpunit.xml`, `composer test`).
- The same suite runs against **MySQL 8.4** through `backend/phpunit.mysql.xml` (`composer test:mysql`, `make backend-test-mysql`) using the dedicated `veyra_test` database, catching driver-specific behavior in migrations, foreign keys, queries, and transactions. The test database is created and granted by `docker/mysql/init/10-create-test-database.sh`; CI runs the same suite in a separate MySQL job.
- Both PHPUnit configs declare every test variable as both `<env force="true">` and `<server>`. Container env injection puts `APP_ENV`, `DB_*`, and session settings into `$_SERVER`, which Laravel's Env repository reads before `<env>` values; mirroring them as `<server>` entries keeps tests isolated from the development database.
- Feature tests cover the HTTP contract: authentication, CSRF/stateful behavior where testable, authorization, validation, status codes, envelope shape, pagination, filters, cart totals, checkout transactions, stock restoration, dashboard metrics, and customer deactivation.
- Contract and documentation tests (`tests/Feature/Docs`, `tests/Support/OpenApi.php`) parse `docs/openapi.yaml` and validate live API replies with `opis/json-schema`: OpenAPI 3.1 structure, reference resolution, two-way route coverage, security/CSRF/error declarations, FormRequest field/required parity, example validity, live responses for every documented operation, error envelopes, the `/docs` page, raw spec headers, and self-hosted Swagger UI assets. Current backend suite: **256 tests / 4,511 assertions** on SQLite and MySQL, including 19 documentation tests.
- Unit tests cover pure logic: `OrderStatus` transition matrix and `ShippingCalculator` thresholds.
- Factories provide explicit states: `UserFactory` (`admin()`, `inactive()`), `ProductFactory` (`inactive()`, `outOfStock()`, `lowStock()`, `featured()`), and `OrderFactory` (`pending()`, `processing()`, `shipped()`, `delivered()`, `cancelled()`).
- Larastan (PHPStan) and Pint run as required gates. No `any`-style PHPDoc escapes in application code; `@mixin`/generics are used where Laravel needs type help.

### 10.2 Frontend

- **Vitest + React Testing Library + MSW**; tests render through a shared `renderApp` helper (QueryClient with retries disabled, in-memory data router, providers). API calls are mocked at the network boundary with MSW.
- Component tests: design-system primitives, `ProductCard`, `PriceTag`, `QuantitySelector`, `OrderStatusBadge`, `Pagination`, empty/error states.
- Feature and integration tests: login and redirect, catalog filtering by URL state, add-to-cart flow and cart badge update, checkout submission and error mapping, customer order detail, admin shell and access states, dashboard loading/error/period behavior, admin product tables/forms/image manager, category CRUD and conflicts, order list filters and status-transition dialogs, customer list/detail and activation, plus unit coverage for admin filter params and Zod/dollar helpers.
- The MSW mock backend is stateful and mirrors the API contract, including admin guards, validation envelopes, pagination, order transitions with restocking, category conflicts, and image limits; test fixtures are typed.
- Gates: ESLint, Prettier check, `tsc --noEmit`, Vitest run, and Vite production build. Current suite: **20 files / 201 tests**. The storefront shell test also asserts the footer's normal-anchor **API docs** link points to `/docs`.

### 10.3 CI/CD pipeline

GitHub Actions (`.github/workflows/ci.yml`) runs on pushes and pull requests to `main` (and manually):

1. **Backend quality (`backend`):** PHP 8.4, Composer cache, Pint (`composer lint`), Larastan level 8 (`composer analyse`), Pest on in-memory SQLite (`composer test`).
2. **Backend MySQL parity (`backend-mysql`):** MySQL 8.4 service container, `127.0.0.1 mysql` hosts mapping, and `composer test:mysql` against `veyra_test`.
3. **Frontend quality (`frontend`):** Node 24, npm cache, `npm ci`, Prettier check, ESLint, TypeScript, OpenAPI lint (`npm run docs:lint`), Vitest, and Vite production build.
4. **Docker build and smoke test (`docker`):** after the three jobs above, Buildx builds both production images with GHA cache (`load: true`), then runs `SMOKE_BUILD=0 sh ./scripts/smoke-prod.sh` with those images. The script generates ephemeral secrets, migrates, checks `/up`, SPA routes, `/docs`, `/docs-assets/*`, `/docs/openapi.yaml`, `/healthz`, the public API, 404s, security/cache headers, and a cookie + CSRF + registration + `/auth/me` round trip, then tears the stack down.
5. **Deploy (`deploy.yml`, manual only):** `workflow_dispatch` with an optional `image_tag` for rollback. The build job pushes commit-SHA and `latest` images to GHCR (unless `image_tag` is supplied). The deploy job is gated by the protected `production` GitHub Environment, uploads `compose.prod.yaml` over SSH, logs the server into GHCR, pulls the images, runs `php artisan migrate --force`, restarts with `up -d --no-build --wait`, and probes `/up`. It never runs on pull requests. Required secrets and host setup are documented in `DEPLOYMENT.md`.

The production image build and CI workflows are validated with `docker compose --env-file .env.production.example -f compose.prod.yaml config`, YAML parsing, and `actionlint`.

---

## 11. Evolution guidelines

Where new code belongs:

| Change | Location |
| --- | --- |
| New endpoint for an existing use case | Controller action + Form Request + route; add/extend service method if business logic changes |
| New business rule | Service or domain enum; test at service/feature level |
| New database field | Migration + model cast/fillable + Resource + Form Request + tests + OpenAPI |
| New resource authorization rule | Policy method + feature test for allowed and denied actors |
| New API error condition | Business exception subclass with stable code + OpenAPI response + frontend message handling |
| New frontend data view | Feature folder: API function → query hook → page → tests |
| Documentation page or Swagger UI asset change | `DocsController` / `resources/views/docs.blade.php` or `public/docs-assets`, plus `DocsPageTest` |
| New shared visual pattern | `components/ui` only after it is used in at least two places |
| New configuration value | `config/commerce.php` or relevant config file, `.env.example`, and deployment docs |

**Definition of done for a feature:** backend validation and authorization, server-side business rules, frontend loading/error/empty states, responsive and keyboard-accessible UI, tests for critical paths, OpenAPI updated, and CI green.
