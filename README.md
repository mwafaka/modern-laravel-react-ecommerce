# Veyra — Full-Stack E-Commerce Platform

A production-oriented e-commerce application built with **Laravel 13**, **React 19 + TypeScript**, **MySQL 8.4**, **Docker**, and **GitHub Actions**. Veyra pairs a warm, editorial storefront with a practical admin console, a versioned REST API documented by an authoritative OpenAPI 3.1 contract, and a hardened deployment path for Linux servers.

![PHP](https://img.shields.io/badge/PHP-8.4-777BB4?style=flat-square&logo=php&logoColor=white)
![Laravel](https://img.shields.io/badge/Laravel-13-FF2D20?style=flat-square&logo=laravel&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8.4-4479A1?style=flat-square&logo=mysql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)
![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1-6BA539?style=flat-square&logo=openapiinitiative&logoColor=white)
![Tests](https://img.shields.io/badge/tests-263%20API%20%2B%20201%20web-brightgreen?style=flat-square)

> **Status:** Phase 9 of 9 is complete. Every feature below is implemented and verified: the storefront, admin console, REST API, OpenAPI documentation, production images, CI/CD workflows, security/performance/accessibility pass, and deployment runbook. The repository is ready to publish.

---

## Screenshots

| Storefront | Catalog |
| --- | --- |
| ![Home page](docs/screenshots/home.png) | ![Catalog with URL-synchronized filters](docs/screenshots/catalog.png) |
| **Product detail** | **Bag** |
| ![Product detail with stock state and add to bag](docs/screenshots/product-detail.png) | ![Cart with server-priced lines and quantity controls](docs/screenshots/cart.png) |
| **Checkout** | **Order history** |
| ![Cash-on-delivery checkout](docs/screenshots/checkout.png) | ![Customer order history](docs/screenshots/orders.png) |
| **Admin dashboard** | **Admin products** |
| ![Admin dashboard with KPI cards and sales trend](docs/screenshots/admin-dashboard.png) | ![Admin product management](docs/screenshots/admin-products.png) |
| **Admin orders** | **Admin customers** |
| ![Admin order management](docs/screenshots/admin-orders.png) | ![Admin customer directory](docs/screenshots/admin-customers.png) |
| **API reference** | |
| ![Swagger UI at /docs](docs/screenshots/api-docs.png) | |

---

## What Veyra does

Veyra is a complete direct-to-consumer store with cash-on-delivery checkout and a professional operations console:

- **Storefront** — browse, search, filter, sort, and paginate the catalog; view rich product details; manage a persistent server-priced bag; check out with cash on delivery; review order history and cancel pending orders.
- **Accounts** — register, sign in, and sign out with Sanctum's HttpOnly session-cookie + CSRF flow. Accessible forms, field-level validation, and focus management throughout.
- **Admin console** — sales and revenue dashboard with a seven/thirty/ninety-day period switch, product and category management with image uploads, order fulfilment transitions with notes, customer activation, and low-stock monitoring.
- **REST API** — versioned `/api/v1` JSON API with one consistent response envelope, explicit error codes, layered authorization, and an OpenAPI 3.1 contract with a self-hosted Swagger UI at `/docs`.
- **Operations** — Dockerized development and production stacks, a hardened three-service production Compose file, an isolated production smoke test, GitHub Actions CI (SQLite + MySQL parity, frontend, image builds, smoke), and a manual environment-gated deploy workflow.

**Deliberate scope:** online payment processing is a non-goal for this version. Cash on delivery keeps the focus on order integrity, authorization, and operations; the payment status model is designed so a gateway can be added without reshaping orders.

---

## Feature tour

### Storefront

- **Home** (`/`) — editorial hero, category collections, and featured products.
- **Catalog** (`/products`) — search, category, price range, sort, and pagination are all synchronized with the URL, so filtered views survive reloads and can be shared. Debounced search, inline category-option retry, empty and error states.
- **Product detail** (`/products/:slug`) — stock state, sale pricing, and add-to-bag. Guests are sent to sign in and returned to the product afterward.
- **Bag** (`/cart`) — server-priced lines, quantity controls, free-shipping progress, unavailable-item warnings, and `409` conflict recovery.
- **Checkout** (`/checkout`) — cash-on-delivery form whose Zod schema mirrors backend rules; server `422` errors map back onto fields, and stock/empty-bag conflicts are handled explicitly.
- **Orders** (`/account/orders`, `/account/orders/:id`) — paginated history, timeline detail, and cancellation while an order is pending, with "no payment due" states for cancelled orders.
- **Auth** (`/login`, `/register`) — HttpOnly Sanctum session cookies with CSRF bootstrap; protected routes redirect back after sign-in.

### Admin console

Sign in with `admin@veyra.test` / `password`; the storefront header shows an **Admin** link for administrators. Guests opening an admin URL are sent to sign in and returned afterward, and signed-in customers get a `403` access-restricted page instead of the admin shell.

- **Dashboard** (`/admin/dashboard`) — seven-, thirty-, and ninety-day periods kept in the URL; revenue, orders, average order value, pending orders, customers, and low-stock KPI cards; an SVG sales-trend chart with a data-table fallback; top products, low-stock products, and recent orders.
- **Products** (`/admin/products`) — URL-synchronized search, category, status, stock, sort, and pagination; create/edit form with validation and dollar-to-cent conversion; up to five product images with alt text, cover ordering, upload, and confirmed deletion.
- **Categories** (`/admin/categories`) — searchable, sortable, paginated list; create/edit modal with an immutable generated slug; deletion warns first and reports a `409` conflict inside the dialog when products still reference the category.
- **Orders** (`/admin/orders`) — search, status, payment, date range, sort, and pagination; order detail with items, totals, customer, delivery address, timeline, and only the valid next transitions. Each transition asks for confirmation with an optional note; `409` conflicts stay in the dialog.
- **Customers** (`/admin/customers`) — searchable directory with order counts and lifetime spend; detail view with recent orders, account info, and deactivate/reactivate confirmation dialogs. Deactivation blocks sign-in and new orders until reactivation.
- **Responsive shell** — fixed sidebar on desktop, top bar and slide-over navigation on narrower screens; wide tables scroll inside their own wrapper.

### API and documentation

The authoritative contract is [`docs/openapi.yaml`](docs/openapi.yaml): OpenAPI 3.1.0 with **36 operations** (34 `/api/v1` operations plus `/sanctum/csrf-cookie` and `/up`). Browse it at `/docs` on either dev origin (`http://localhost:5173/docs` through Vite or `http://localhost:8080/docs` directly) or on a production gateway.

- The docs page is server-rendered with accessible landmarks, a single visible heading, a server-rendered endpoint index, links to the raw spec at `/docs/openapi.yaml`, and a self-hosted Swagger UI with no third-party CDN dependency.
- **Try it out** refreshes `/sanctum/csrf-cookie` and echoes the decoded `XSRF-TOKEN` cookie as `X-XSRF-TOKEN`; the required CSRF header field is pre-filled so Swagger UI's own validation passes before the interceptor swaps in the latest token.
- All API errors use one envelope: `{ "message": "...", "code": "...", "errors": { ... } }` (`errors` only for validation failures).
- See [`docs/API_CONVENTIONS.md`](docs/API_CONVENTIONS.md) for authentication, envelopes, errors, pagination, and the endpoint catalog.

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser"]
        SPA["React 19 SPA<br/>Vite build, route-level code splitting"]
    end

    subgraph Edge["Host edge (TLS)"]
        TLS["Caddy / Nginx + certbot<br/>sets X-Forwarded-For to browser IP"]
    end

    subgraph Prod["compose.prod.yaml (no published app/db ports)"]
        GW["gateway — Nginx :80<br/>SPA, /storage, /docs-assets, security headers"]
        APP["app — PHP 8.4 FPM + OPcache<br/>Laravel 13 API, cached config/routes/views"]
        DB[("mysql 8.4<br/>named volume")]
        GW -->|"FastCGI over internal network<br/>/api, /sanctum, /up, /docs"| APP
        APP -->|"private network"| DB
    end

    SPA -->|"HTTPS, same origin"| TLS --> GW
    GW -->|"SPA + static assets"| SPA
```

- **Monorepo, two deployables:** `backend/` (Laravel JSON API) and `frontend/` (React SPA).
- **Pragmatic layered backend:** controllers adapt HTTP, Form Requests validate, Policies authorize, Services own use cases and transactions, Eloquent models own persistence, and API Resources shape output.
- **Feature-sliced frontend:** each capability owns its API functions, query hooks, schemas, components, and pages; shared UI lives in a small design-system layer.
- **Same origin in production:** the gateway serves the SPA, `/storage`, and `/docs-assets`, and forwards API traffic to PHP-FPM. There is no CORS in production and no cross-site cookies.
- **Server owns the truth:** prices, stock, totals, order status, and permissions are always computed or checked on the backend.

Local development keeps the same request shapes: Vite on `:5173` proxies `/api`, `/sanctum`, `/storage`, `/up`, `/docs`, and `/docs-assets` to Nginx on `:8080`, preserving `Host`/`Origin` so Sanctum treats requests as first-party.

Read the full design in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md); the production topology is detailed in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## Quick start

The development stack runs entirely in Docker; no host PHP, Composer, or Node install is needed. Requirements:

- Docker Engine or Docker Desktop with Compose v2
- Git
- Free ports `5173` (Vite), `8080` (API via Nginx), and `3306` (MySQL on loopback)

### First-time setup

**macOS, Linux, WSL, or Git Bash:**

```sh
sh ./scripts/setup.sh
# or: make setup
```

**Windows (PowerShell):**

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
```

The setup script is safe to re-run. It copies `.env.example` to the git-ignored `.env`, generates `APP_KEY` when missing, builds the images, starts the stack, installs Composer dependencies, runs migrations, prepares the `veyra_test` database, and seeds local demo data.

### URLs and demo accounts

| URL | Service |
| --- | --- |
| <http://localhost:5173> | Storefront SPA (Vite dev server) |
| <http://localhost:5173/docs> | Interactive API reference through the Vite proxy |
| <http://localhost:8080/docs> | Interactive API reference direct from Laravel/Nginx |
| <http://localhost:8080/up> | Laravel health check through Nginx |

The local seeder runs only outside production and is idempotent. It creates two accounts (password `password` for both), 5 categories, 12 products, 5 orders across every status, and a 2-item cart for the customer:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@veyra.test` | `password` |
| Customer | `customer@veyra.test` | `password` |

In production the seeder refuses to run. Create the first administrator interactively with `php artisan app:create-admin`.

### Everyday commands

```sh
docker compose up -d --wait        # start (waits until every service is healthy)
docker compose ps                  # status and health
docker compose down                # stop (keeps MySQL data and dependency volumes)
docker compose logs -f             # follow logs
docker compose exec app sh         # shell in the PHP container
docker compose exec app php artisan migrate
docker compose exec app php artisan db:seed                            # local demo data (refused in production)
docker compose exec app php artisan app:create-admin                   # interactive admin account creation
docker compose exec app composer test                                  # Pest on SQLite in memory
docker compose exec app composer test:mysql                            # Pest parity run on MySQL 8.4 (veyra_test)
docker compose exec app composer lint                                  # Pint
docker compose exec app composer analyse                               # Larastan level 8
docker compose exec frontend npm run test                              # Vitest
docker compose exec frontend npm run lint                              # ESLint
docker compose exec frontend npm run typecheck                          # tsc
docker compose exec frontend npm run build                             # production bundle
docker compose exec frontend npm run docs:lint                         # Redocly OpenAPI lint
```

A `Makefile` provides shortcuts (`make help`), including `make check` (lint, static analysis, OpenAPI lint, tests, typecheck, and production build), `make smoke-prod`, and the production helpers.

---

## Testing and quality evidence

Every gate below passes locally and in CI.

| Area | Result |
| --- | --- |
| Backend tests (SQLite in-memory) | **263 Pest tests / 4,595 assertions** |
| Backend tests (MySQL 8.4 parity) | **263 Pest tests / 4,595 assertions** |
| Backend formatting | Pint passes (153 files) |
| Backend static analysis | Larastan / PHPStan **level 8** — no errors |
| Frontend tests | **201 Vitest tests across 20 files** (Testing Library + MSW) |
| Frontend checks | Prettier, ESLint, and strict `tsc` pass; `any` is disallowed |
| OpenAPI lint | Redocly validates `docs/openapi.yaml` with no warnings |
| OpenAPI contract tests | Two-way route coverage, security/error responses, Form Request fields, embedded examples, live responses for every operation, error envelopes, and `/docs` rendering/assets |
| Dependencies | `composer audit` clean; `npm audit --omit=dev` 0 vulnerabilities |
| Production bundle | Vite build succeeds; route-level code splitting keeps the shared entry at ~466 kB (~147 kB gzip) with per-page chunks of 1–17 kB |
| Production images | Both multi-stage images build cleanly |
| Production smoke test | `scripts/smoke-prod.sh` passes against the isolated `veyra-smoke` stack |
| Accessibility | Lighthouse accessibility **1.0** on audited storefront, auth, cart, checkout, order, admin, and production `/docs` pages; best-practices and SEO 1.0 |
| Performance | Query-budget feature tests bound query counts on catalog, product detail, cart, order history/detail, admin lists/details, and dashboard regardless of seeded dataset size |

### Production smoke test

`scripts/smoke-prod.sh` builds and starts the full production stack under the isolated `veyra-smoke` project with generated throwaway secrets and verifies, through the gateway:

- `/up`, `/`, `/products` (SPA fallback), `/docs`, `/docs/openapi.yaml`, `/docs-assets/*`, `/robots.txt`, `/healthz`, `/api/v1/products`, and 404s for unknown API routes and missing storage files.
- Security headers, including the strict `Content-Security-Policy` (`script-src 'self'`, `style-src 'self'`, `style-src-attr 'unsafe-inline'`), plus `Cache-Control: no-cache` on `index.html`.
- The complete cookie + CSRF + registration + `/api/v1/auth/me` round trip.
- Per-client registration rate limiting through distinct `X-Forwarded-For` values: the first client is throttled with `429` after six attempts while a second client still receives a validation `422`, proving the gateway forwards the edge client IP rather than collapsing everyone behind one proxy address.

```sh
# POSIX shells (Linux, macOS, WSL) or Git Bash on Windows
sh ./scripts/smoke-prod.sh
```

It tears everything down with `down -v` unless `KEEP=1`. Run it directly during development to validate `.env.production` settings, or via `make smoke-prod`.

### CI and deployment

- **CI** (`.github/workflows/ci.yml`) runs on pushes and pull requests to `main`: backend Pint, Larastan, Pest on SQLite; MySQL 8.4 parity via `composer test:mysql`; frontend Prettier, ESLint, TypeScript, Redocly OpenAPI lint, Vitest, and production build; then a Docker job that builds both production images and runs `SMOKE_BUILD=0 sh ./scripts/smoke-prod.sh`.
- **Deploy** (`.github/workflows/deploy.yml`) is manual only (`workflow_dispatch`), gated by the protected `production` GitHub Environment and its secrets. It builds and pushes SHA-tagged + `latest` images to GHCR, uploads `compose.prod.yaml` to the server over SSH, pulls the images, runs `migrate --force`, restarts with `up -d --no-build --wait`, and probes `/up`. Entering an existing 40-character commit SHA in `image_tag` redeploys or rolls back without rebuilding.

---

## Security and production readiness

Phase 9 reviewed the codebase against the OWASP Top 10 and API Security Top 10. There are no open high or critical findings.

**Authentication and session handling**

- Sanctum's stateful SPA flow: HttpOnly session cookie + `XSRF-TOKEN` cookie; no tokens in `localStorage`. CSRF protection applies to all state-changing requests, and stateful requests require a matching `Origin`/`Referer`.
- Login throttles failed attempts per email + IP; logout is intentionally reachable by deactivated accounts so an inactive session can still be invalidated, while every other protected route returns `403 account_disabled`.
- Registration, login, and checkout are rate limited (`register`: 5/min per IP; `checkout`: 10/min per user; general API: 120/min per user or IP).

**Authorization and input handling**

- Role middleware, policies, ownership checks, scoped route bindings, and Form Requests each cover a distinct risk; admin customer routes bind only customer accounts, so admin IDs resolve to `404`.
- Mass assignment is constrained by model `Fillable` attributes and explicit service inputs; the client never supplies prices, totals, statuses, or owner IDs.
- Uploads are validated for MIME, extension, size (2 MB), dimensions, and count (5 per product), stored on the `public` disk under generated ULID names, and replaced/deleted transactionally.
- Eloquent and React escape output by default; the frontend has no `dangerouslySetInnerHTML`, `eval`, or `new Function`, and no user-controlled URLs are rendered as HTML.

**Headers and client IPs**

- The gateway sends `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and a strict CSP with `script-src 'self'` and no inline scripts or stylesheets. Swagger UI's inline styles are limited to `style-src-attr 'unsafe-inline'` and docs page CSS/JS is externalized.
- Trusted proxies are configured via `TRUSTED_PROXIES` (default `*` in `compose.prod.yaml`, safe because PHP-FPM is only reachable through the gateway on an internal network). The gateway forwards the edge proxy's `X-Forwarded-For` unchanged, so Laravel resolves the right-most untrusted client IP and rate limits key on the real browser address.
- HSTS is intentionally left to the TLS-terminating edge proxy.

**Production configuration**

- `APP_ENV=production`, `APP_DEBUG=false`, `LOG_CHANNEL=stderr`, secure cookies, restricted CORS (same-origin in production), generic `500` error envelopes, and no demo seeding.
- The production app image runs `--no-dev` with an authoritative Composer autoloader, removes test/dev files, and fails fast at startup if `APP_KEY` is missing or `APP_DEBUG=true`. It builds and caches config, routes, and views at boot.
- Secrets come from the server environment (`.env.production`, never committed); `.env.production.example` contains placeholders only. Release and deploy workflows run against protected environments.

---

## Performance and accessibility

**Backend**

- Eager loading and aggregate queries keep hot endpoints at constant query counts; `QueryBudgetTest` enforces budgets for the public catalog and product detail, cart, order history and detail, admin products list/detail, admin orders list, admin customers list/detail, and the admin dashboard.
- Indexes back the catalog, order, stock, and dashboard queries (documented in [`docs/DATABASE.md`](docs/DATABASE.md)).
- Production serves cached config, routes, and views with OPcache enabled; the app container reports `Config CACHED`, `Routes CACHED`, and `Views CACHED` under `php artisan about`.

**Frontend**

- Every route is lazy-loaded with `React.lazy` + `Suspense`, so the shared entry bundle is ~466 kB (146.9 kB gzip) and page chunks are 1–17 kB (the Zod schema chunk is ~121 kB / 36.7 kB gzip).
- TanStack Query caches and invalidates by domain; list filters live in the URL so navigation is cache-friendly and shareable.
- Hashed Vite assets are served immutable by the gateway while `index.html` is `no-cache`.

**Accessibility**

- Shared `Input`, `Textarea`, and `Select` components wire `id`, label, hint, error, `aria-invalid`, and `aria-describedby`; forms use `noValidate` with React Hook Form + Zod and focus the first invalid field.
- Dialogs trap focus, close on `Escape` or overlay click, and restore focus; toasts are live regions (`role="status"` / `role="alert"`); route changes move focus to `<main id="main-content">`; skip links and landmarks are present on every layout.
- Contrast passes on muted footer text, cart thumbnail links are hidden from assistive tech in favor of text links with clear names, and product thumbnails use descriptive alt text or decorative placeholders.
- Lighthouse scored accessibility 1.0, best practices 1.0, and SEO 1.0 across the home, catalog, product detail, login, register, cart, checkout, order history, order detail, all admin pages, and the production `/docs` page.

---

## Design decisions

1. **Server-authoritative commerce.** Clients send product IDs and quantities, never prices or totals. Every line, discount, shipping threshold, and stock check is recomputed on the backend inside a database transaction.
2. **Money as integer cents.** All amounts are stored and exchanged as integer USD cents and formatted at the UI edge; no floats.
3. **Transactional inventory.** Checkout locks cart items and products in ascending ID order, validates all availability before writing, decrements stock, snapshots line prices/titles, and clears the bag. Cancellation locks the order, restores stock, and appends history.
4. **Sanctum SPA cookies over bearer tokens.** HttpOnly cookies with CSRF bootstrap keep tokens out of JavaScript; the SPA never persists credentials in `localStorage`.
5. **One API error envelope and versioned prefix.** `/api/v1` with `{ message, code, errors? }` makes frontend error handling predictable and keeps the contract testable.
6. **Contract-tested OpenAPI.** The spec is validated by Redocly and verified by Pest in both directions (routes → spec, spec → live responses), so documentation cannot drift silently from implementation.
7. **Small, focused layers.** Thin controllers, Form Requests, Policies, Services, and API Resources; frontend features own their API hooks, schemas, and pages. No abstraction without a concrete reason.
8. **Hardened single-origin production gateway.** Static SPA, self-hosted docs, `/storage`, security headers, and FastCGI proxying live in one Nginx gateway; the app and database stay on an internal network with no published ports.
9. **Cash on delivery now, payment-ready model later.** `payment_method` and `payment_status` exist as enums on orders so adding a gateway does not require reshaping the data model.
10. **Accessible by construction.** Reusable form primitives, focus management, route focus, and tested keyboard/dialog behavior are part of the design system, not retrofits.
11. **TypeScript 6.0 with strict, type-aware linting.** TypeScript 7's native compiler does not yet expose the API `typescript-eslint` needs for type-aware linting, so the project pins `typescript ~6.0.3`; upgrading is a one-line devDependency bump once supported.

---

## Production deployment

The production stack is `compose.prod.yaml` and is documented end to end in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). It runs three services with no source bind mounts:

| Service | Image (multi-stage target) | Exposure |
| --- | --- | --- |
| `app` | `docker/php/Dockerfile` → `production` (PHP 8.4 FPM, OPcache, `--no-dev`) | Internal network only; no published port |
| `gateway` | `docker/gateway/Dockerfile` → `production` (Node 24 builds the SPA; Nginx serves it, `/docs-assets`, and `/storage`) | `127.0.0.1:${APP_PORT:-8080}:80` for the host TLS edge proxy |
| `mysql` | `mysql:8.4` with a named `mysql_data` volume | Internal network only; no published port |

Every service has a healthcheck and `restart: unless-stopped`; logs use the `json-file` driver capped at 10 MB × 3 files per container. `scripts/smoke-prod.sh` validates the stack in isolation, and the manual deploy workflow promotes SHA-tagged images to a protected production environment.

Operator shortcuts (using `.env.production` and `compose.prod.yaml`):

```sh
make prod-build      # build both production images
make prod-up         # start the stack and wait for health
make prod-down       # stop the stack (keeps volumes)
make prod-migrate    # run one-off migrations in the app image
make prod-logs       # follow logs
make smoke-prod      # isolated production smoke test
```

The runbook covers Linux provisioning, `.env.production` secrets, TLS termination with Caddy or Nginx + certbot, first-admin creation, migrations, scheduled backups and tested restores, rollback, monitoring, and troubleshooting.

---

## Documentation

| Document | Purpose |
| --- | --- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System context, backend and frontend design, accessibility, security, runtime topology, key decisions |
| [`docs/DATABASE.md`](docs/DATABASE.md) | Data model, constraints, indexes, and transactional workflows |
| [`docs/API_CONVENTIONS.md`](docs/API_CONVENTIONS.md) | Authentication, response envelope, errors, pagination, and the endpoint catalog |
| [`docs/openapi.yaml`](docs/openapi.yaml) | Authoritative OpenAPI 3.1 contract for every documented operation and schema |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Production topology, provisioning, TLS, CI/CD, migrations, backups, rollback, monitoring |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Phase-by-phase delivery plan, deliverables, and exit criteria |

---

## Repository layout

```text
.
├── .github/workflows/
│   ├── ci.yml                          # Backend (SQLite + MySQL), frontend, Docker images, smoke test
│   └── deploy.yml                      # Manual, environment-gated GHCR build/push and SSH deploy
├── backend/                            # Laravel 13 API
│   ├── app/
│   │   ├── Console/Commands/           # app:create-admin
│   │   ├── Enums/                      # UserRole, OrderStatus, PaymentStatus, PaymentMethod
│   │   ├── Exceptions/                 # Domain/business exceptions rendered as API errors
│   │   ├── Http/
│   │   │   ├── Controllers/Api/V1/     # Auth, Catalog, Cart, Checkout, Orders, Admin
│   │   │   ├── Middleware/             # Admin role, active-account enforcement
│   │   │   ├── Requests/               # Form Requests grouped by domain
│   │   │   └── Resources/              # API Resources grouped by domain
│   │   ├── Models/
│   │   ├── Policies/
│   │   ├── Providers/
│   │   └── Services/                   # Auth, Catalog, Cart, Checkout, Orders, Customers, Dashboard
│   ├── bootstrap/
│   ├── config/                         # Includes cors.php and trustedproxy.php
│   ├── database/                       # Factories, migrations, seeders
│   ├── routes/
│   ├── public/docs-assets/             # Self-hosted Swagger UI CSS, JS, and license notices
│   ├── tests/                          # Feature, unit, OpenAPI contract, security, query-budget tests
│   ├── composer.json
│   ├── phpstan.neon                    # Larastan level 8
│   ├── phpunit.xml                     # SQLite in-memory suite
│   └── phpunit.mysql.xml               # MySQL 8.4 parity suite (veyra_test)
├── frontend/                           # React 19 + TypeScript SPA
│   ├── src/
│   │   ├── app/                        # Router (lazy routes), providers, query client
│   │   ├── components/                 # ui, layout (incl. RouteFocus), order, product
│   │   ├── features/                   # auth, products, categories, cart, checkout, orders, admin
│   │   ├── hooks/
│   │   ├── lib/                        # Axios client, formatting, error normalization, utilities
│   │   ├── styles/                     # Tailwind entry and design tokens
│   │   ├── test/                       # Vitest setup, MSW handlers, render helpers
│   │   └── main.tsx
│   ├── Dockerfile
│   ├── package.json
│   ├── redocly.yaml
│   ├── eslint.config.js
│   ├── tsconfig.json
│   └── vite.config.ts
├── docker/
│   ├── nginx/                          # Development Nginx config
│   ├── gateway/                        # Production Nginx gateway, CSP/security headers, XFF maps
│   ├── php/                            # PHP-FPM Dockerfile (dev + production), PHP/OPcache INIs, entrypoints
│   └── mysql/                          # MySQL init scripts (creates veyra_test)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API_CONVENTIONS.md
│   ├── DATABASE.md
│   ├── DEPLOYMENT.md
│   ├── ROADMAP.md
│   ├── openapi.yaml
│   └── screenshots/                    # README screenshots
├── scripts/
│   ├── setup.ps1                       # One-command Windows setup
│   ├── setup.sh                        # One-command macOS / Linux / WSL setup
│   └── smoke-prod.sh                   # Isolated production Compose build + smoke test
├── .env.example                        # Development environment template
├── .env.production.example             # Production environment template (placeholders only)
├── compose.yaml                        # Development stack
├── compose.prod.yaml                   # Hardened production stack
├── Makefile
└── README.md
```

---

## Roadmap

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Architecture, conventions, and repository foundation | ✅ Complete |
| 2 | Docker development stack, Laravel and React scaffolding | ✅ Complete |
| 3 | Database schema, authentication, authorization, error envelope | ✅ Complete |
| 4 | Commerce APIs: catalog, cart, checkout, orders, admin | ✅ Complete |
| 5 | Storefront frontend: catalog, cart, checkout, orders, auth | ✅ Complete |
| 6 | Admin dashboard frontend | ✅ Complete |
| 7 | OpenAPI 3.1 specification and Swagger UI | ✅ Complete |
| 8 | Production Docker, GitHub Actions CI/CD, deployment docs | ✅ Complete |
| 9 | Security and production-readiness review, performance/accessibility pass, final README | ✅ Complete |

Possible next steps beyond this version: an online payment gateway against the existing `payment_method`/`payment_status` model, transactional email notifications, product reviews, and multi-warehouse inventory. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the evolution guidelines.
