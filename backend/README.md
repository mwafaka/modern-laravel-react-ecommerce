# Veyra API

Laravel 13 JSON API for the Veyra e-commerce platform. The API is served under `/api/v1` and authenticates the first-party SPA with Sanctum session cookies and CSRF protection.

- Environment configuration is supplied by the root Docker Compose stack (see the repository root `.env.example`).
- Run commands inside the `app` container, for example:
  - `docker compose exec app php artisan test`
  - `docker compose exec app composer lint`
  - `docker compose exec app composer analyse`

See the [root README](../README.md) and [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md) for setup and design details.
