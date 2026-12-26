# Database Design

Veyra uses **MySQL 8.4 LTS** (InnoDB, `utf8mb4`, `utf8mb4_unicode_ci`) in development and production. Feature tests run on SQLite in-memory for speed, and CI repeats the suite against MySQL 8.4 to verify driver-specific behavior.

Migrations are the source of truth for the physical schema. This document explains the model, constraints, and transactional rules the schema is designed to protect.

---

## 1. Conventions

- **Engine/charset:** InnoDB, `utf8mb4`, `utf8mb4_unicode_ci`.
- **Primary keys:** unsigned `BIGINT AUTO_INCREMENT` (`id`).
- **Foreign keys:** `<singular>_id`; actions are explicitly chosen (restrict, cascade, or set null) — never left to guesswork.
- **Timestamps:** `created_at` / `updated_at` are UTC. `order_status_histories` stores only `created_at` because entries are immutable.
- **Enums:** stored as short `VARCHAR` columns and mapped to PHP backed enums. Values are validated in Form Requests and service logic. This avoids expensive MySQL `ENUM` alterations and keeps migrations portable.
- **Money:** unsigned `BIGINT` cents with `_cents` suffix. No floats, no `DECIMAL` display values.
- **Quantities and stock:** unsigned `INTEGER`.
- **Booleans:** `TINYINT(1)` via Laravel `boolean`.
- **Soft deletes:** none. Products hard-delete; order history survives through immutable snapshots.
- **Naming:** Laravel defaults for indexes and foreign keys (`products_category_id_foreign`, etc.).

---

## 2. Entity-relationship diagram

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

---

## 3. Tables

### 3.1 `users`

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | PK, auto-increment |
| `name` | `VARCHAR(255)` | Required |
| `email` | `VARCHAR(255)` | Required, unique, stored lowercase |
| `password` | `VARCHAR(255)` | Required, hashed via Laravel `hashed` cast |
| `role` | `VARCHAR(20)` | Default `customer`; values: `customer`, `admin` |
| `is_active` | `BOOLEAN` | Default `true` |
| `remember_token` | `VARCHAR(100)` | Nullable (framework column) |
| `created_at`, `updated_at` | `TIMESTAMP` | Nullable |

Indexes: `UNIQUE (email)`, `INDEX (role, is_active)` for the admin customer directory.

Notes:

- `role` and `is_active` are never mass-assignable from registration or public input. Registration explicitly sets `role = customer` and `is_active = true`; admin creation uses the console command; customer activation uses `CustomerService`.
- Users are not deleted by the application. Foreign keys restrict deletion if orders exist and cascade only the user's cart.

### 3.2 `categories`

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | PK |
| `name` | `VARCHAR(100)` | Required, unique |
| `slug` | `VARCHAR(120)` | Required, unique; generated at creation; immutable |
| `description` | `TEXT` | Nullable |
| `created_at`, `updated_at` | `TIMESTAMP` | Nullable |

Notes:

- Slug generation: `Str::slug(name)`, truncated to leave room for a numeric suffix; if it exists, append `-2`, `-3`, … until unique.
- A category with products cannot be deleted. `CategoryService` checks and throws `CategoryInUseException`; the foreign key `products.category_id` uses `RESTRICT` as a backstop.

### 3.3 `products`

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | PK |
| `category_id` | `BIGINT UNSIGNED` | FK → `categories.id`, `ON DELETE RESTRICT` |
| `name` | `VARCHAR(160)` | Required |
| `slug` | `VARCHAR(180)` | Required, unique; generated at creation; immutable |
| `sku` | `VARCHAR(64)` | Required, unique; stored uppercase |
| `description` | `TEXT` | Required |
| `price_cents` | `BIGINT UNSIGNED` | Required, ≥ 1 |
| `compare_at_price_cents` | `BIGINT UNSIGNED` | Nullable, ≥ `price_cents` when present; display only |
| `stock_quantity` | `INT UNSIGNED` | Default `0`, 0–1,000,000 |
| `is_active` | `BOOLEAN` | Default `true`; inactive products are hidden from public APIs and cannot be purchased |
| `is_featured` | `BOOLEAN` | Default `false`; used for home page merchandising |
| `created_at`, `updated_at` | `TIMESTAMP` | Nullable |

Indexes:

- `UNIQUE (slug)`, `UNIQUE (sku)`
- `INDEX (category_id)` (foreign key support and category filters)
- `INDEX (is_active, category_id)` — public catalog filtered by category
- `INDEX (is_active, price_cents)` — price sorting/filtering on active products
- `INDEX (is_active, created_at)` — default "newest" ordering
- `INDEX (is_active, is_featured, created_at)` — featured product queries
- `INDEX (is_active, stock_quantity)` — low-stock and out-of-stock monitoring

Notes:

- `price_cents` and `compare_at_price_cents` checks are enforced in Form Requests; unsigned columns provide a lower-bound backstop. The compare-at relationship is validated in `ProductService`/Form Request after merging existing values on update.
- Updating stock is immediate and has no reservation ledger. Checkout decrements stock under row locks; cancellation increments it back. There is no "reserved" state.
- Deleting a product cascades images and cart items and sets `order_items.product_id = NULL`.

### 3.4 `product_images`

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | PK |
| `product_id` | `BIGINT UNSIGNED` | FK → `products.id`, `ON DELETE CASCADE` |
| `path` | `VARCHAR(255)` | Required; relative path on the `public` disk, e.g. `products/01J...webp` |
| `alt_text` | `VARCHAR(150)` | Nullable |
| `sort_order` | `INT UNSIGNED` | Default `0`; lower values display first |
| `created_at`, `updated_at` | `TIMESTAMP` | Nullable |

Indexes: `INDEX (product_id, sort_order)`.

Notes:

- Maximum five images per product is enforced by `ProductImageService` with `ImageLimitExceededException` → `409 image_limit_reached`.
- New uploads receive `sort_order = max(existing) + 1` (or `0` for the first). The cover image is the image with the lowest `sort_order`, then lowest `id`.
- The `url` and `primary_image_url` fields in API responses are derived from `path` as `/storage/<path>`.
- Rows and files are removed together on image delete or product delete; files are deleted after the database commit. A failed file deletion is logged, not surfaced as a server error, because the database is authoritative.

### 3.5 `carts`

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | PK |
| `user_id` | `BIGINT UNSIGNED` | FK → `users.id`, `ON DELETE CASCADE`, **unique** |
| `created_at`, `updated_at` | `TIMESTAMP` | Nullable |

Notes: one persistent cart per user, created lazily. The unique index prevents duplicate carts under concurrent first access.

### 3.6 `cart_items`

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | PK |
| `cart_id` | `BIGINT UNSIGNED` | FK → `carts.id`, `ON DELETE CASCADE` |
| `product_id` | `BIGINT UNSIGNED` | FK → `products.id`, `ON DELETE CASCADE` |
| `quantity` | `INT UNSIGNED` | Required, 1–99 (service/validation) |
| `created_at`, `updated_at` | `TIMESTAMP` | Nullable |

Indexes: `UNIQUE (cart_id, product_id)`, `INDEX (product_id)`.

Notes:

- No prices are stored. `unit_price_cents` and `line_total_cents` in the API are computed from the current product row at read time.
- Adding to an existing product updates the quantity of the existing row.
- Deleting a product cascades its cart items.
- A line whose product is inactive or whose quantity exceeds current stock remains visible with `available = false` until the customer updates/removes it or checkout rejects it.

### 3.7 `orders`

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | PK |
| `order_number` | `VARCHAR(40)` | Required, unique; `VY-` + uppercase ULID (e.g. `VY-01JFB2Z8R5T4M3XQ9K7N6C1A0B`) |
| `user_id` | `BIGINT UNSIGNED` | FK → `users.id`, `ON DELETE RESTRICT` |
| `status` | `VARCHAR(20)` | `pending`, `processing`, `shipped`, `delivered`, `cancelled` |
| `payment_status` | `VARCHAR(20)` | `pending`, `paid` |
| `payment_method` | `VARCHAR(20)` | `cod` (cash on delivery) |
| `shipping_name` | `VARCHAR(120)` | Snapshot of recipient name |
| `shipping_phone` | `VARCHAR(30)` | Snapshot |
| `shipping_address_line1` | `VARCHAR(180)` | Snapshot |
| `shipping_address_line2` | `VARCHAR(180)` | Nullable snapshot |
| `shipping_city` | `VARCHAR(100)` | Snapshot |
| `shipping_state` | `VARCHAR(100)` | Snapshot |
| `shipping_postal_code` | `VARCHAR(20)` | Snapshot |
| `shipping_country` | `CHAR(2)` | ISO 3166-1 alpha-2, uppercase snapshot |
| `customer_note` | `VARCHAR(500)` | Nullable |
| `subtotal_cents` | `BIGINT UNSIGNED` | Sum of item line totals |
| `shipping_total_cents` | `BIGINT UNSIGNED` | Computed at checkout by `ShippingCalculator` |
| `total_cents` | `BIGINT UNSIGNED` | `subtotal_cents + shipping_total_cents` |
| `placed_at` | `TIMESTAMP` | Set at checkout; timestamps passed to APIs as ISO-8601 UTC |
| `created_at`, `updated_at` | `TIMESTAMP` | Nullable |

Indexes:

- `UNIQUE (order_number)`
- `INDEX (user_id, placed_at)` — customer order history
- `INDEX (status, placed_at)` — admin status filters and dashboard counts
- `INDEX (payment_status)` — admin payment filter
- `INDEX (placed_at)` — date-range reporting

Notes:

- Shipping details are copied into the order so later address changes cannot rewrite history. There is no separate addresses book.
- Totals are snapshots computed under product locks at checkout. There are no post-placement edits to items or totals.
- Revenue reporting counts orders where `status != 'cancelled'` (see API conventions for metric definitions).
- `payment_status` becomes `paid` only when an admin transitions the order to `delivered`; otherwise it is `pending`. Cancelled orders remain `pending` since no money was collected. Refunds and partial payments are out of scope.

### 3.8 `order_items`

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | PK |
| `order_id` | `BIGINT UNSIGNED` | FK → `orders.id`, `ON DELETE CASCADE` |
| `product_id` | `BIGINT UNSIGNED` | Nullable; FK → `products.id`, `ON DELETE SET NULL` |
| `product_name` | `VARCHAR(160)` | Snapshot at purchase |
| `product_sku` | `VARCHAR(64)` | Snapshot at purchase |
| `product_image` | `VARCHAR(255)` | Nullable snapshot of cover image `path` at purchase |
| `unit_price_cents` | `BIGINT UNSIGNED` | Snapshot at purchase |
| `quantity` | `INT UNSIGNED` | Required, 1–99 |
| `line_total_cents` | `BIGINT UNSIGNED` | `unit_price_cents * quantity` |
| `created_at`, `updated_at` | `TIMESTAMP` | Nullable |

Indexes: `INDEX (order_id)`, `INDEX (product_id)`.

Notes:

- Snapshots let order history render accurately after products are renamed, repriced, or deleted. `product_image` stores a relative path and the API resolves it to `/storage/...`; if the file no longer exists on disk, the frontend shows its placeholder.
- Top-product reporting groups by snapshot fields so deleted products still appear in historical sales totals (with `product_id = null` if the product no longer exists).

### 3.9 `order_status_histories`

| Column | Type | Constraints / notes |
| --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | PK |
| `order_id` | `BIGINT UNSIGNED` | FK → `orders.id`, `ON DELETE CASCADE` |
| `changed_by_id` | `BIGINT UNSIGNED` | Nullable; FK → `users.id`, `ON DELETE SET NULL` |
| `from_status` | `VARCHAR(20)` | Nullable; `NULL` for the initial placement entry |
| `to_status` | `VARCHAR(20)` | Required |
| `note` | `VARCHAR(500)` | Nullable |
| `created_at` | `TIMESTAMP` | Immutable entry timestamp |

Indexes: `INDEX (order_id, created_at)`.

Notes: every order receives an initial `NULL → pending` entry at checkout. Customer cancellation and admin transitions append one entry each with the acting user and note.

### 3.10 Framework tables

Laravel's standard support tables are present but are not domain entities:

- `sessions` — database session driver for Sanctum SPA sessions (`SESSION_DRIVER=database`).
- `cache`, `cache_locks` — database cache for rate limiting and framework cache (`CACHE_STORE=database`).
- `jobs`, `job_batches`, `failed_jobs` — default queue tables; the queue connection is `sync` in this version, so no worker service is required.
- `personal_access_tokens` — Sanctum's token table; kept for future token-based API clients, unused by the cookie-based first-party SPA.
- `password_reset_tokens` — default users-table migration artifact; password reset is not exposed.

---

## 4. Deletion and retention rules

| Action | Effect |
| --- | --- |
| Delete category with no products | Category row removed |
| Delete category with products | Rejected with `409 category_in_use`; FK `RESTRICT` is a backstop |
| Delete product | Product row removed; `product_images` and `cart_items` cascade; `order_items.product_id` set to `NULL`; image files removed after commit; order snapshots preserved |
| Delete product image | Image row removed; file removed after commit |
| Delete order | No application endpoint; FK cascades would remove items and history if done manually |
| Deactivate customer | `users.is_active = false`; all data retained; login and protected routes denied |
| Delete user | No application endpoint; FK `RESTRICT` protects order history |

---

## 5. Transaction boundaries

All multi-step state changes run inside `DB::transaction`. Row locks are taken in a fixed order to avoid deadlocks.

**Global lock order:** `cart` → `order` (when applicable) → `products` in ascending `id` order.

### 5.1 Cart mutation (add / update quantity / remove)

```text
BEGIN
  get or create cart for user
  SELECT cart FOR UPDATE                         -- serializes cart changes and checkout
  if add/update:
      SELECT product FOR UPDATE                  -- current active flag, price, stock
      validate active and requested total quantity <= stock (and <= 99)
      insert or update cart_items
  if remove:
      delete owned cart_item
COMMIT
```

- A lock on the product row orders the stock check against concurrent checkout/cancellation updates.
- Prices are not copied into the cart; subsequent reads always use the product's current price.

### 5.2 Checkout

```text
BEGIN
  SELECT cart FOR UPDATE                         -- second concurrent checkout waits here
  SELECT cart_items for cart
  if empty: throw CartEmptyException             -- 409 cart_empty

  SELECT products WHERE id IN (...) ORDER BY id FOR UPDATE
  validate each product exists, is_active, stock_quantity >= quantity
      collect all failures -> throw InsufficientStockException  -- rollback, 409

  compute line totals from locked prices, subtotal, shipping via ShippingCalculator
  create order (status=pending, payment_status=pending, payment_method=cod)
  create order_items snapshots
  create initial order_status_history (null -> pending)
  for each product: stock_quantity -= quantity
  delete cart_items for cart
COMMIT
```

- Every failure after `BEGIN` rolls back the order, items, history, stock, and cart changes together.
- Because the cart row is locked and cleared in the same transaction, a double-submitted checkout either waits and observes an empty cart (`409 cart_empty`) or fails and rolls back cleanly.

### 5.3 Order status transition / cancellation

```text
BEGIN
  SELECT order FOR UPDATE
  validate transition using OrderStatus::canTransitionTo()   -- else 409 invalid_order_transition
  if target is cancelled:
      SELECT order_items JOIN products ... ORDER BY products.id FOR UPDATE
      for each existing product: stock_quantity += quantity
  update order.status
  if target is delivered: order.payment_status = paid
  insert order_status_history
COMMIT
```

- Customer cancellation is the same path restricted to owner + `pending`.
- Items whose product was deleted are skipped during restocking because there is no inventory row to update.
- Delivered and cancelled orders have no outgoing transitions, so repeated requests return `409 invalid_order_transition` and cannot double-restock.

### 5.4 Product delete

```text
BEGIN
  SELECT product FOR UPDATE
  collect image paths
  DELETE product                                  -- cascades images and cart items; order_items set null
COMMIT
delete image files from public disk (failures logged)
```

Deleting the database rows first keeps the system consistent even if file cleanup fails.

### 5.5 Customer deactivate / reactivate

Single `UPDATE users SET is_active = ?`. New logins and protected requests are blocked by `AuthService` and `EnsureAccountIsActive`; no transaction is required.

---

## 6. Query and indexing notes

- Catalog listing eager loads `category` and `images` and uses `withCount` only where counts are displayed, avoiding N+1 queries.
- Public product queries always include `is_active = true`.
- Admin lists paginate in SQL; filters and whitelisted sorts translate to indexed columns where possible.
- `LIKE '%term%'` searches cannot use a B-tree index. This is acceptable for the catalog size in scope and is the documented scaling seam for a future full-text or external search index.
- Dashboard aggregates run as grouped SQL queries over the requested date range; no per-order PHP loops for revenue totals.
- Order lists eager load `items` (and `user` for admin) in a fixed number of queries regardless of page size.

---

## 7. Seeding strategy

- **Production:** only the schema is migrated. No demo users, products, or orders. An administrator is created with `php artisan app:create-admin`, which prompts for name, email, and password.
- **Local / demo:** `DatabaseSeeder` refuses to run when `APP_ENV=production`. It is idempotent and creates a documented local admin (`admin@veyra.test`), a demo customer (`customer@veyra.test`), both with password `password`, 5 categories, 12 products with varied stock levels, a small set of orders covering every status with items and status history, and a 2-item cart for the customer, so the dashboard and order screens are meaningful immediately.
- Factories mirror the schema for tests: `UserFactory` (`admin`, `inactive` states), `CategoryFactory`, `ProductFactory` (`inactive`, `outOfStock`, `lowStock`, `featured`), `ProductImageFactory`, `CartFactory`, `CartItemFactory`, `OrderFactory` (`pending`, `processing`, `shipped`, `delivered`, `cancelled`), `OrderItemFactory`, `OrderStatusHistoryFactory`.

---

## 8. Test database notes

- `phpunit.xml` defaults to `DB_CONNECTION=sqlite` and `DB_DATABASE=:memory:`; every feature test uses `RefreshDatabase`.
- SQLite ignores `FOR UPDATE` and unsigned constraints. Tests therefore assert business outcomes and rollback behavior, not SQL syntax.
- `phpunit.mysql.xml` (`composer test:mysql`, `make backend-test-mysql`) runs the same suite against MySQL 8.4 in the dedicated `veyra_test` database with the production charset/collation and foreign keys enabled, catching index-length, enum-string, lock, and aggregate differences. The CI `backend-mysql` job will run the same configuration.
- `veyra_test` is created and granted by `docker/mysql/init/10-create-test-database.sh` (auto-run on a fresh MySQL volume, or once via `make test-db` for existing volumes). The parity config always forces `veyra_test` and never targets the development database.
- Date grouping for dashboard tests should use fixed test dates and the application timezone (`UTC`) to stay deterministic.
