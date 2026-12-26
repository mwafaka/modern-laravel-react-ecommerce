# Delivery Roadmap

The project is built in gated phases. Each phase ends with a working, verified increment, a short list of technical decisions, the commands used, and test evidence. The next phase starts only after confirmation.

## Phase status

| Phase | Name | Status | Depends on |
| --- | --- | --- | --- |
| 1 | Architecture and repository foundation | ✅ Complete | — |
| 2 | Docker development environment and application scaffolding | ✅ Complete | Phase 1 |
| 3 | Database, authentication, and authorization | ✅ Complete | Phase 2 |
| 4 | Commerce APIs and business logic | ✅ Complete | Phase 3 |
| 5 | Storefront frontend | ✅ Complete | Phase 4 |
| 6 | Admin dashboard frontend | ✅ Complete | Phase 5 |
| 7 | OpenAPI 3.1 documentation and Swagger UI | ✅ Complete | Phases 4 and 6 |
| 8 | Production Docker, CI/CD, and deployment documentation | ✅ Complete | Phases 6 and 7 |
| 9 | Security review, production-readiness review, final README | ✅ Complete | Phase 8 |

---

## Phase 1 — Architecture and repository foundation

**Deliverables**

- Repository conventions: `.gitignore`, `.editorconfig`, `.gitattributes`, Git `main` branch.
- Architecture document covering system context, backend layering, frontend structure, runtime topology, security, and testing.
- Database design document covering schema, relationships, constraints, indexes, and transaction boundaries.
- API conventions and planned endpoint catalog.
- Roadmap and initial README.

**Exit criteria**

- Every major technology and structural decision has a recorded rationale and trade-off.
- Local documentation links resolve; repository ignores environment secrets correctly.
- No placeholder application code or empty framework folders are committed.

---

## Phase 2 — Docker development environment and application scaffolding

**Scope**

- Development Compose stack: Nginx, PHP-FPM, MySQL 8.4, Vite dev server.
- Scaffold Laravel 13 in `backend/` and the React + TypeScript + Vite app in `frontend/`.
- Configure PHP extensions, OPcache, healthchecks, named volumes, and Makefile developer commands.
- Install Sanctum, configure API routing, CORS, stateful domains, and `/up` health endpoint.
- Establish code-quality tooling: Pint, Larastan, Pest, ESLint, Prettier, Vitest setup.

**Exit criteria**

- `docker compose up -d` starts a healthy stack from a clean checkout plus documented setup command.
- Laravel responds at `http://localhost:8080/up`; Vite responds at `http://localhost:5173` and proxies `/api`, `/sanctum`, and `/storage`.
- `php artisan` and `composer` run inside the app container; `npm` runs in the frontend container.
- Baseline lint, static analysis, and smoke tests pass.

**Delivered notes**

- Stack: `mysql` (8.4, healthy), `app` (PHP 8.4 FPM + Composer, healthy), `nginx` (gateway on `:8080`, healthy), `frontend` (Node 24 + Vite on `:5173`, healthy).
- One-command setup: `scripts/setup.ps1` on Windows, `scripts/setup.sh` / `make setup` elsewhere. A single git-ignored root `.env` (from `.env.example`) feeds both Compose and Laravel; setup generates `APP_KEY`.
- Vite proxies `/api`, `/sanctum`, `/storage`, and `/up` to Nginx without changing `Origin`, keeping Sanctum cookies first-party.
- Frontend pins TypeScript `~6.0.3` (not 7.x) because TypeScript 7's native compiler does not yet expose the JavaScript API required by `typescript-eslint`'s type-checked linting; the rest of the stack (ESLint 10, React 19, Vite 8, Tailwind 4) is current.
- No business routes exist yet: only `/up`, `/sanctum/csrf-cookie`, and the base migrations. Missing `/api/v1/*` routes already render as JSON 404s, and CORS preflight for the SPA origin is verified.

---

## Phase 3 — Database, authentication, and authorization

**Scope**

- Migrations, models, enums, factories, and seeders for users, catalog, carts, orders, and status history.
- SPA authentication: CSRF cookie, register, login, logout, current user.
- Roles (`customer`, `admin`), active-account enforcement, admin middleware, policies.
- Centralized API exception rendering and consistent error envelope.
- Admin creation command; demo seeder restricted to local environments.
- Pest feature tests for authentication and authorization; MySQL parity check.

**Exit criteria**

- Auth cookie flow works end to end through the Vite proxy.
- Registration always creates a customer; admin routes reject customers with `403`.
- Deactivated customers cannot sign in or continue using authenticated endpoints.
- Test suite and Larastan pass.

**Delivered notes**

- Schema: `users` (with `role`, `is_active`), `categories`, `products`, `product_images`, `carts`, `cart_items`, `orders`, `order_items`, `order_status_histories` — InnoDB/`utf8mb4_unicode_ci`, string-backed enums, explicit foreign-key actions, indexes, and unsigned integer money in cents. Models use Laravel 13 attributes (`#[Fillable]`, `#[Hidden]`, `#[UsePolicy]`); factories provide `admin`, `inactive`, `inactiveProduct`, `outOfStock`, `lowStock`, `featured`, and per-status order states.
- Auth: Sanctum SPA cookie flow (`GET /sanctum/csrf-cookie`, `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`). No token storage in the browser. Registration always forces `customer` + `is_active = true`; login normalizes email, rate-limits failures (5 per minute per email+IP), rejects inactive accounts with `403 account_disabled`, regenerates the session, and logout invalidates it.
- Authorization: `active` and `admin` middleware aliases, `access-admin` gate, `OrderPolicy` and `CartItemPolicy` via `#[UsePolicy]`. Deactivated accounts are blocked on every authenticated route.
- Errors: all `/api/v1` failures render the `{message, code[, errors]}` envelope from `bootstrap/app.php`; `BusinessException` subclasses render themselves. Unknown routes → `404 not_found`, bad methods → `405 method_not_allowed`, CSRF → `419 csrf_token_mismatch`, unexpected exceptions → generic `500 server_error`.
- Admin bootstrap: `php artisan app:create-admin` (interactive; registered via `->withCommands()`). `DatabaseSeeder` refuses production and seeds `admin@veyra.test` / `customer@veyra.test` (password `password`), 5 categories, 12 products, 5 orders across every status, and a 2-item cart. A fresh MySQL volume automatically creates and grants the separate `veyra_test` database via `docker/mysql/init/10-create-test-database.sh`.
- Tests: Pest covers registration, login/logout/session, rate limiting, authorization (guest/customer/admin/inactive), policies, error envelopes, schema/FK behavior, seeder idempotency and production guard, the admin command, and the `OrderStatus` transition matrix. Quality gates: Pint, Larastan level 8, 57 SQLite tests / 239 assertions, and the same 57 tests against MySQL 8.4 via `composer test:mysql` all pass; the auth cookie flow was verified end to end through the Vite proxy.
- Test-environment isolation: `phpunit.xml` / `phpunit.mysql.xml` set every test variable as both `<env force="true">` and `<server>`, because container-injected variables arrive in `$_SERVER` and take precedence over `<env>` alone. This keeps tests off the development database.

---

## Phase 4 — Commerce APIs and business logic

**Scope**

- Public catalog: categories, product list with search/filter/sort/pagination, product detail.
- Admin catalog: category CRUD, product CRUD, image upload/delete with validation and limits.
- Persistent cart: get, add, update quantity, remove item, server-side totals and stock checks.
- Checkout: shipping validation, price recomputation, row locking, order creation, stock decrement, cart clear.
- Customer orders: list, detail, cancel pending order.
- Admin: order list/detail/status transitions, customer list/detail/activation, inventory filters, dashboard metrics.
- Pest tests for all endpoints, policies, validation, and transactional behavior.

**Exit criteria**

- All endpoints in `docs/API_CONVENTIONS.md` are implemented with Form Requests, Resources, Services, and Policies.
- Tampered prices or quantities cannot change order totals.
- Concurrent checkout and cancellation are protected by transactions and row locks.
- Backend format, static analysis, and test gates pass.

**Delivered notes**

- Layering: thin controllers under `Api/V1/{Catalog,Cart,Checkout,Orders,Admin}` delegate to services in `app/Services/{Catalog,Cart,Checkout,Orders,Customers,Dashboard,Pricing}`; Form Requests validate and normalize input; API Resources shape every response; `CartItemPolicy` and `OrderPolicy` enforce ownership. Business conflicts are dedicated exceptions rendering the standard envelope: `insufficient_stock`, `cart_empty`, `invalid_order_transition`, `category_in_use`, and `image_limit_reached` (all `409`).
- Public catalog: `GET /categories`, `GET /products` (search, category slug, price range, normalized `featured` boolean, whitelisted sort, pagination default 12 / max 48), and `GET /products/{slug}` (active only; inactive/unknown → `404 not_found`).
- Cart: lazily created per user; add/update/remove lock the cart then product rows, cap lines at 99 units, sum duplicate adds, and always recompute line prices from current products. Cart responses mark each line `available` with an issue message, exclude unavailable lines from totals, and apply `ShippingCalculator` (flat 800 cents, free at 10000 cents, configurable in `config/commerce.php`).
- Checkout: single transaction locking cart → items → products ascending by ID. All availability/stock failures are collected into `errors.items` before any write; every line is recomputed from locked prices; totals ignore any client-supplied money/status/owner fields. Creates `VY-<ULID>` order + snapshots + initial history, decrements stock, clears cart items, returns `201` Order detail. Route uses a `checkout` limiter of 10 attempts/minute per user. Cancellation locks the order, validates the transition, restocks existing products in ID order, appends history, and keeps payment `pending` until delivery.
- Admin: dashboard KPIs/series computed in SQL over UTC periods `7/30/90` (cancelled orders excluded, zero-filled series, top-5 products, recent 5 orders, low-stock list). Category/product CRUD with immutable generated slugs and uppercased SKUs; product delete cascades images/cart lines, nulls order-item product references, and removes files after commit. Images are stored on the `public` disk as `products/<ulid>.<ext>` with MIME/extension/size (2048 KB)/dimension (4000×4000) validation and a five-image cap; image delete promotes the next cover. Admin orders support search/status/payment/date filters, whitelisted sorts, and strict transition table with payment paid on delivery and restock on cancellation. Customer directory is scoped via `Route::bind('user', … role = customer)` so admin IDs return `404`; stats exclude cancelled orders; deactivation blocks login and authenticated routes while reactivation restores access.
- Tests: Pest suites cover public catalog, cart, checkout (tamper attempts, stock conflicts, rollback, double submit, rate limit), customer orders, admin access, categories, products/images (PNG/JPEG/WebP generated without GD, fake disk assertions, dimension/limit rejections), orders (transition matrix, restock, payment), customers, and dashboard metrics. Quality gates: Pint (145 files), Larastan level 8 (`[OK] No errors`), **236 tests / 2113 assertions** passing on SQLite and MySQL 8.4 via `composer test:mysql`.

---

## Phase 5 — Storefront frontend

**Scope**

- Design system and application shell (header, mobile navigation, footer, cart indicator).
- Pages: home, catalog, product detail, login, register, cart, checkout, order history, order detail, 404.
- Axios client, CSRF handling, normalized API errors, TanStack Query hooks, route guards.
- URL-synchronized catalog filters, responsive product grid, cart quantity controls, checkout form.
- Loading, error, empty, and success states for every data view.
- Vitest + Testing Library + MSW tests for components and key flows.

**Exit criteria**

- Customer journey works end to end against the Dockerized API.
- Storefront is responsive from 360px upward and keyboard accessible.
- ESLint, TypeScript, frontend tests, and production build pass.

**Delivered notes**

- Design system: Tailwind 4 CSS-first tokens in `src/styles/app.css` (warm canvas, ink, forest accent, clay sale accent, danger), self-hosted Fraunces + Manrope via Fontsource, and accessible UI primitives (`Button`, `Input`, `Select`, `Textarea`, `Alert`, `Modal`, `ConfirmDialog`, `Pagination`, `QuantitySelector`, `Skeleton`, `EmptyState`, `ErrorState`, `ToastProvider`). The storefront shell provides a sticky header with live bag badge and account menu, a mobile navigation dialog, footer, skip link, and scroll-to-top on pathname changes without the smooth-scroll animation.
- Pages and routing: home, catalog, product detail, login, register, cart, checkout, order history, order detail, and 404. `ProtectedRoute` sends guests to `/login?redirect=<internal path>` and only restores validated in-app paths; `GuestRoute` redirects signed-in users away from auth screens. Every data view implements skeleton loading, a retryable error state, and an illustrative empty state.
- Data layer: a single Axios instance (`baseURL: /api/v1`, `withCredentials`, `withXSRFToken`, 15s timeout) with shared CSRF cookie bootstrapping and normalized `ApiError`. TanStack Query keys live in `lib/query-keys.ts`; queries retry once only for network/timeout/5xx, mutations never retry. Auth mutations clear private caches and seed the current-user query; cart mutations write the returned full cart into the cache.
- Catalog: URL-synchronized `search`, `category`, `min_price_cents`, `max_price_cents`, `featured`, `sort`, `page`, and `per_page`; dollar price inputs convert to cents; search is debounced 350ms and replaces history; filter changes reset page and omit default values; pagination keeps previous results while loading.
- Cart and checkout: server totals only; quantity controls reflect stock and surface `409` conflicts without dropping the line; unavailable lines are excluded from totals and block checkout until removed. Checkout is cash-on-delivery only, validates shipping details with Zod mirroring backend rules, maps `422` errors to fields, handles `409` stock/empty conflicts with a link back to the bag, and seeds the order detail cache after success so the confirmation renders immediately.
- Orders: paginated history and detail pages with chronological status timeline and a dialog-based cancellation for pending orders only. Cancelled orders show "No payment due" and cancellation-specific summary copy because the API keeps payment `pending` when nothing was collected.
- Tests: **112 Vitest tests in 13 files** (jsdom, Testing Library, stateful MSW mock backend) covering UI primitives, router/auth guards, catalog URL state, product detail, cart, checkout, and orders. Real Chromium E2E against the Docker stack verified guest redirect → login → add to bag → cart quantity edit → checkout validation → COD order placement → cancel with note → order history → sign out → register, plus 360px viewport checks with no horizontal overflow and the mobile menu/nav breakpoint switching correctly.
- Backend hardening found during E2E: `bootstrap/app.php` now calls `redirectGuestsTo(fn (): ?string => null)` so unauthenticated `/api/v1/*` requests always render the JSON `401 unauthenticated` envelope, even when the client omits `Accept: application/json` (previously the missing `login` route produced a 500). Regression test added to `ErrorEnvelopeTest.php`.
- Verification: frontend `format:check`, `lint`, `typecheck`, `npm test` (13 files / **112 tests**), and `npm run build` pass. The build reports only Vite's advisory for a single ~679 kB JS chunk (~204 kB gzip); route-level lazy loading is deferred to the Phase 9 performance pass. Backend Pint (145 files), Larastan level 8 (`[OK] No errors`), and **237 Pest tests / 2117 assertions** pass.

---

## Phase 6 — Admin dashboard frontend

**Scope**

- Admin shell with responsive sidebar and top bar.
- Dashboard with KPI cards, sales trend visualization, top products, recent orders, low-stock list.
- Product management: list, filters, create/edit forms, image upload/delete.
- Category management: list, create, edit, delete with conflict feedback.
- Order management: filters, detail, status transitions with notes and confirmation.
- Customer management: list, detail, activate/deactivate.
- Component and integration tests.

**Exit criteria**

- Admin routes are inaccessible to customers and guests.
- Every admin mutation uses server validation errors and query invalidation correctly.
- Dashboard and management views have loading, error, and empty states and work on mobile.
- Full frontend quality gates pass.

**Delivered notes**

- Shell and access control: the router keeps a separate top-level `/admin` branch behind `AdminRoute` and `AdminLayout` (fixed sidebar from `lg`, top bar with slide-over navigation below it, body scroll lock, focus-trapped dialogs, admin cool-gray canvas and Manrope typography). Guests are redirected to `/login?redirect=<path>` and returned after sign-in; signed-in non-admins see the `ForbiddenPage` 403 screen without mounting the admin layout. The storefront header links admins to the console on desktop and in the mobile account dialog. Signing out clears admin caches alongside cart, orders, and current-user data.
- Dashboard: `?period=7|30|90` (default 30 omitted from the URL), six KPI cards, accessible SVG sales trend with a "View daily sales data" table, top products, low-stock list, and recent orders. Period changes reuse cached data with `keepPreviousData`; every panel has loading, retryable error, and empty states.
- Products: URL-synchronized search (350ms debounced), category, status, stock, sort, and pagination on the list; inline category-option failure with retry; delete confirmation. The shared create/edit form validates with React Hook Form + Zod (dollar inputs converted to integer cents, compare-at ≥ price, SKU uppercase), maps server `422` keys such as `price_cents` and `compare_at_price_cents` back onto form fields, and keeps global errors in an alert. The image manager enforces client type/size checks, alt text, the five-image limit, cover promotion, and confirmed deletion.
- Categories: search/sort/paginated table, create/edit modal with immutable generated slug, product counts, and confirmed deletion. When a category is still referenced, the confirmation warns first and a `409` response is shown inside the dialog while the category remains.
- Orders: URL-synchronized search, status, payment, date range, sort, and pagination; an end-before-start range is rejected before mutating the URL and explained with an alert. Detail view shows items, totals, customer, delivery address, optional note, chronological timeline, and only the actions allowed by the transition table. Each transition uses a confirmation dialog with a 500-character optional note, default-note hint, and in-dialog `409` conflict feedback. Successful transitions seed the detail cache and invalidate admin order lists, dashboard, products, and public order caches.
- Customers: paginated directory with search, status, sort, order counts, lifetime spend, last order, and initials avatars; detail page with four stat cards, recent orders, account panel, and deactivate/reactivate actions behind confirmation dialogs. Inactive accounts show a warning banner; `404` during an update closes the dialog with a toast, while other failures stay in the dialog.
- Data layer: typed query keys, API functions, and TanStack Query hooks in `frontend/src/features/admin` cover dashboard, products, categories (including a lightweight option query), orders, and customers. Admin filter parsing/serialization lives in `params.ts`, and form schemas/dollar helpers live in `schemas.ts`. Every admin mutation relies on server validation and updates or invalidates affected admin, dashboard, and public catalog caches.
- Tests: **201 Vitest tests in 20 files** pass, including **89 new admin tests in 7 files** (shell/access and dashboard, products and images, categories, orders, customers, plus `params.ts` and `schemas.ts` unit coverage). The stateful MSW mock backend was extended for admin auth, validation, filters, pagination, order transitions with restocking, customer activation, category conflicts, and image limits. jsdom object-URL stubs keep image previews deterministic; the upload success test asserts the multipart request via a handler override because Vitest cannot read jsdom `Blob` request bodies.
- Verification: frontend `format:check`, `lint`, `typecheck`, `npm test` (20 files / **201 tests**), and `npm run build` pass. Vite reports only the advisory for an ~804 kB JS chunk (~229 kB gzip); route-level lazy loading remains in the Phase 9 performance pass. Backend gates remain unchanged: Pint (145 files), Larastan level 8 (`[OK] No errors`), and **237 Pest tests / 2117 assertions** pass.
- Live Chromium E2E against the Docker stack verified guest redirect with `redirect` preservation, customer 403, admin sign-in, dashboard periods/metrics, product list filters, product creation and editing, image upload (cover shown and served on the storefront product page) and deletion, category creation/deletion plus the in-use `409` conflict in the dialog, pending → processing order transition with a note persisted in history, customer deactivate/reactivate with banner and access changes, slide-over mobile navigation at a narrow viewport with no page-level horizontal overflow (wide tables scroll inside their wrapper), and sign-out clearing the session and re-triggering the guest redirect. The database was restored afterward with `php artisan migrate:fresh --seed --force`.

---

## Phase 7 — OpenAPI 3.1 documentation and Swagger UI

**Scope**

- Authoritative `docs/openapi.yaml` describing every endpoint, schema, security scheme, and error response.
- Public `/docs` Swagger UI route with accessible landmarks, page title, and a link to the raw spec.
- Contract tests or schema validation ensuring documented endpoints and envelopes match implementation.

**Exit criteria**

- Spec validates as OpenAPI 3.1.
- Every route in the endpoint catalog is documented; no undocumented `/api/v1` routes remain.
- Swagger UI works in development, production build, and deep links.

**Delivered**

- **Contract:** `docs/openapi.yaml` (OpenAPI 3.1.0, 11 tags, 36 operations: 34 `/api/v1` operations plus `/sanctum/csrf-cookie` and `/up`) documents request/response schemas, the `sanctumSession` cookie security scheme, the required `X-XSRF-TOKEN` header, pagination envelopes, reusable error responses, rate-limit headers, and valid embedded examples. The HTML/YAML documentation routes `/docs` and `/docs/openapi.yaml` are verified by page tests and intentionally excluded from API route coverage.
- **Docs UI:** `DocsController` serves `/docs` and the raw `/docs/openapi.yaml`; `resources/views/docs.blade.php` provides landmarks, a skip link, a descriptive title/meta description, raw-spec links, a server-rendered `<details>` endpoint index covering all 36 operations, and Swagger UI 5.36 assets self-hosted under `backend/public/docs-assets` with upstream license files. Swagger UI uses deep linking, credentialed requests, one visible `h1`, AA-contrast method/control overrides, a labeled server selector, and an interceptor that refreshes `/sanctum/csrf-cookie` and applies `X-XSRF-TOKEN`; required CSRF header fields are pre-filled for "Try it out". The SPA footer links to `/docs` with a normal anchor, and Vite proxies `/docs` and `/docs-assets`.
- **Tooling and tests:** Redocly config (`frontend/redocly.yaml`), `npm run docs:lint`, and `make docs-lint`; `tests/Feature/Docs` adds **19 tests** backed by `tests/Support/OpenApi.php` (Symfony YAML + Opis JSON Schema) for spec structure, references, unique operation IDs, two-way route coverage, security/CSRF/error consistency, 20 FormRequest field/required mappings, embedded examples, live seeded responses and error envelopes for every operation, `/docs` markup, raw spec headers, and asset presence. `frontend/public/robots.txt` serves a valid robots response through Vite.
- **Verification:** Redocly valid with 0 warnings; Pint (150 files), Larastan level 8 (`[OK] No errors`); **256 Pest tests / 4,511 assertions** pass on SQLite and MySQL 8.4; frontend `format:check`, `lint`, `typecheck`, **201 Vitest tests / 20 files**, and production build pass. Live Chromium verified `/docs` via both `http://localhost:5173/docs` and `http://localhost:8080/docs`: accessible title and landmarks, 36 operations, raw spec headers, deep link `#/Admin_Orders/updateAdminOrderStatus`, Swagger login `POST /api/v1/auth/login` (`200` through the CSRF refresh) followed by `GET /api/v1/auth/me` (`200` with the session cookie), Lighthouse 1.0 for accessibility, best practices, and SEO on both origins, and no console errors.
- **Decisions:** Serve documentation from Laravel with shared read-only `docs/` mounts (the production app image copies `docs/openapi.yaml` and public assets), self-host Swagger UI instead of using a CDN, keep `/docs` out of React Router, and pre-fill the required CSRF header so the contract stays truthful while Swagger UI validation does not block "Try it out".

---

## Phase 8 — Production Docker, CI/CD, and deployment documentation

**Scope**

- Multi-stage production images: PHP-FPM app image and Nginx gateway image serving the built SPA.
- `compose.prod.yaml` with no bind mounts, no exposed database port, healthchecks, restart policies, and log configuration.
- GitHub Actions CI: backend lint/static analysis/tests (SQLite and MySQL), frontend lint/typecheck/tests/build, Docker image builds and smoke test.
- Optional manually triggered deployment workflow or job gated by protected environment and secrets.
- `.env.example`, `.env.production.example`, and `docs/DEPLOYMENT.md` covering Linux provisioning, TLS, migrations, backups, rollback, and monitoring.

**Exit criteria**

- CI is green from a clean checkout.
- Production images build locally and pass a Compose smoke test.
- Deployment runbook is reproducible and contains no real credentials.

**Delivered**

- **Production app image** (`docker/php/Dockerfile`, target `production`): immutable PHP 8.4 FPM image on the shared extension/composer base; `composer install --no-dev --optimize-autoloader --classmap-authoritative`; test files and dev configs removed; copies `docs/openapi.yaml` to `/var/www/docs/openapi.yaml`; `php.production.ini` (errors off/logged to stderr, 256M memory, upload/post limits) and `opcache.production.ini` (no timestamp validation, 192M shared memory, interned strings). `entrypoint.production.sh` fails fast on missing `APP_KEY` or `APP_DEBUG=true` in production, creates writable directories, builds `config:cache`, `route:cache`, and `view:cache` from the runtime environment, fixes storage permissions, and execs PHP-FPM.
- **Production gateway image** (`docker/gateway/Dockerfile`, target `production`): Node 24 build stage (`npm ci`, `npm run build`) feeding `nginx:alpine`; copies the built SPA and self-hosted Swagger UI assets; `production.conf` serves hashed `/assets/` as immutable, `/docs-assets/` and `/storage/` (read-only shared volume) directly, falls back to `index.html` for SPA routes with `no-cache`, forwards `/api`, `/sanctum`, `/up`, `/docs`, and `/docs/openapi.yaml` to `app:9000` via `fastcgi-laravel.conf` with forwarded proto/host/port, answers `/healthz`, compresses responses, denies hidden files, and disables server tokens. `security-headers.conf` adds `nosniff`, frame denial, referrer policy, permissions policy, and CSP on every response.
- **Hardened Compose** (`compose.prod.yaml`): `name: veyra-prod`; `app`, `gateway`, `mysql` services with no bind mounts; MySQL and app publish no ports; an `internal: true` `backend` network plus the gateway on `edge`; gateway bound to `127.0.0.1:${APP_PORT:-8080}`; healthchecks for all three services; `restart: unless-stopped`; capped `json-file` logs (10 MB × 3). Production env enforces `APP_ENV=production`, `APP_DEBUG=false`, database sessions/cache, `SESSION_SECURE_COOKIE=true` by default, `LOG_CHANNEL=stderr`, and required secrets via `${VAR:?}` interpolation. `TRUSTED_PROXIES` defaults to `*` because PHP-FPM is unreachable outside the internal network; Laravel's built-in `TrustProxies` reads it through `backend/config/trustedproxy.php` (placed in config so it works with `config:cache` and during `package:discover`). `.env.production.example` documents every required key with placeholders.
- **Smoke test and operator shortcuts:** `scripts/smoke-prod.sh` (POSIX sh; Git Bash on Windows) builds (or reuses with `SMOKE_BUILD=0`) the production images and starts an isolated stack (`veyra-smoke`, port `18080`) with generated throwaway secrets and an env file, sets `SESSION_SECURE_COOKIE=false` only for the plain-HTTP local test, runs migrations, and checks `/up`, `/`, `/products`, `/docs`, `/docs/openapi.yaml`, `/docs-assets/swagger-ui-bundle.js`, `/robots.txt`, `/healthz`, `/api/v1/products`, 404s, security headers, `Cache-Control: no-cache` on `index.html`, and a complete `/sanctum/csrf-cookie` + registration + `/api/v1/auth/me` cookie flow (sending browser-like `Origin`/`Referer` so Sanctum treats requests as stateful). It always tears down with `down -v` unless `KEEP=1`. `Makefile` adds `prod-build`, `prod-up`, `prod-down`, `prod-logs`, `prod-migrate`, and `smoke-prod`.
- **CI** (`.github/workflows/ci.yml`): `backend` (Pint, Larastan, Pest SQLite), `backend-mysql` (MySQL 8.4 service + `composer test:mysql` with `mysql` hostname mapped to loopback), `frontend` (Prettier, ESLint, typecheck, Redocly lint, Vitest, Vite build), and `docker` (Buildx builds both production images with GHA cache, then `SMOKE_BUILD=0 sh ./scripts/smoke-prod.sh`). **Deploy** (`.github/workflows/deploy.yml`): manual `workflow_dispatch` with optional `image_tag`; build-and-push job publishes SHA + `latest` images to GHCR unless rolling back to an existing tag; deploy job uses the protected `production` environment, uploads `compose.prod.yaml` via SCP, logs the host into GHCR, pulls, runs `migrate --force`, restarts with `up -d --no-build --wait`, and probes `/up`. Both workflows validated with `actionlint`.
- **Documentation:** `docs/DEPLOYMENT.md` covers topology, Ubuntu provisioning and firewall, `.env.production` generation, GHCR setup, first deployment and `app:create-admin`, manual and GitHub Actions deploys, TLS via Caddy or Nginx + certbot (including HSTS and loopback-only 8080), day-two operations and health endpoints, monitoring, migrations, MySQL + public storage backups and restore, Image-SHA and workflow rollback, local smoke testing, CI, troubleshooting, and a go-live checklist. `README.md`, `docs/ARCHITECTURE.md` (sections 4.9, 5.3, 8.2, 10.3), and this roadmap are updated.
- **Verification:** production images build from the repository root; `docker compose --env-file .env.production.example -f compose.prod.yaml config` validates; `actionlint` reports no issues; a full `sh ./scripts/smoke-prod.sh` build and run passes every route, header, and cookie/CSRF assertion. Live Chromium against the production gateway confirmed the SPA home/catalog, `/docs` with 36 operations and no console/CSP errors, and first-party cookie registration with `/auth/me` returning the new user (the HttpOnly session cookie is not readable by JavaScript). Backend gates: Pint (151 files), Larastan level 8 (`[OK] No errors`), **256 Pest tests / 4,511 assertions** on SQLite and MySQL 8.4. Frontend gates: `format:check`, `lint`, `typecheck`, `docs:lint`, **20 files / 201 Vitest tests**, and `npm run build`. All CI job commands pass against a clean local container environment; the remote GitHub Actions run requires pushing the repository.

---

## Phase 9 — Security and production-readiness review

**Scope**

- Review against OWASP Top 10 and API Security Top 10; check auth, IDOR, mass assignment, XSS, CSRF, headers, rate limits, upload handling, and secret hygiene.
- Verify production config: `APP_DEBUG=false`, secure cookies, restricted CORS, no demo seeding, generic 500 responses.
- Performance pass: eager loading, indexes, query counts on hot endpoints, cached config/routes, asset splitting.
- Accessibility pass on key flows and Swagger UI.
- Final README with architecture diagram, screenshots, feature tour, quick start, testing evidence, and design decisions.

**Exit criteria**

- No open high/critical findings.
- Final quality gates pass locally and in CI.
- Repository is ready to publish as a portfolio project.

**Delivered**

- **Security review (OWASP Top 10 / API Security Top 10):** verified cookie-based Sanctum SPA auth with CSRF and origin checks, ownership/policy checks on every customer and admin route, constrained mass assignment, output escaping, upload validation, secret hygiene, and rate limiters on register, login, checkout, and the general API. Fixes landed with tests:
  - Gateway now forwards the edge proxy's `X-Forwarded-For` unchanged (falling back to `$remote_addr`) and maps `X-Forwarded-Proto` strictly to `http`/`https`, so Laravel resolves the real browser client IP through `TRUSTED_PROXIES=*` and per-IP limits do not collapse onto the gateway address. Covered by `ClientIpResolutionTest` and the smoke test.
  - CSP tightened to `script-src 'self'`, `style-src 'self'`, and `style-src-attr 'unsafe-inline'`; the docs page's inline `<style>`/`<script>` were moved to `/docs-assets/veyra-docs.css` and `/docs-assets/veyra-docs.js`.
  - Logout remains available to deactivated accounts (the `active` middleware was removed from that route) so an inactive session can be invalidated; other protected routes still return `403 account_disabled`. Covered by a session test.
  - `nesbot/carbon` updated `3.16.1 → 3.17.0` after two advisories (medium/low) were published during the review; `composer audit` is clean.
- **Production configuration verification:** confirmed on a running production stack that `php artisan about` reports production, debug off, and cached config/routes/views; generic `500` envelopes, no demo seeding, loopback-only gateway, internal app/db, and restricted CORS remain in place.
- **Performance pass:** added `QueryBudgetTest` with constant query-count budgets for public catalog and product detail, cart, order history and detail, admin products list/detail, admin orders list, admin customers list/detail, and the admin dashboard. Route-level code splitting (`React.lazy` + `Suspense` in `frontend/src/app/router.tsx`) reduced the shared entry bundle to ~466 kB (146.9 kB gzip) with per-page chunks of 1–17 kB.
- **Accessibility pass:** shared form primitives wire labels, hints, errors, and `aria-invalid`/`aria-describedby`; forms focus the first invalid field; dialogs trap and restore focus; toasts expose `role="status"`/`role="alert"`; `RouteFocus` moves focus to `<main id="main-content">` after client-side navigation; cart thumbnail links are hidden from assistive tech in favor of clearly named text links; footer contrast was raised; per-route page titles are set. Lighthouse scored accessibility 1.0, best-practices 1.0, and SEO 1.0 across the home, catalog, product detail, login, register, cart, checkout, order history, order detail, all admin pages, and production `/docs`, with zero console errors on `/docs`.
- **Documentation:** final `README.md` rewritten with badges, a screenshot gallery (`docs/screenshots/`), feature tour, Mermaid architecture diagram, quick start with demo accounts and everyday commands, testing evidence, security/performance/accessibility summaries, design decisions, production deployment summary, documentation index, and repository layout. `docs/DEPLOYMENT.md` smoke-test section updated for the CSP asset and per-client rate-limit assertions.
- **Verification:** Pint (153 files), Larastan level 8 (`[OK] No errors`), **263 Pest tests / 4,595 assertions** on SQLite and MySQL 8.4, Redocly validates `docs/openapi.yaml`, `composer audit` clean, frontend `format:check`, `lint`, `typecheck`, `docs:lint`, **20 files / 201 Vitest tests**, `npm run build`, and `npm audit --omit=dev` (0 vulnerabilities) all pass. The production smoke test passes end to end with the tightened CSP, forwarded client IP rate-limit buckets, and full cookie/CSRF flow.
