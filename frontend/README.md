# Veyra Frontend

React 19 + TypeScript SPA for the Veyra e-commerce platform, built with Vite 8, Tailwind CSS 4, React Router 8, TanStack Query 5, and Axios.

The dev server runs in Docker on `http://localhost:5173` and proxies `/api`, `/sanctum`, `/storage`, `/up`, `/docs`, and `/docs-assets` to the backend Nginx service so cookies stay first-party and API documentation is same-origin. npm scripts run inside the `frontend` container:

- `docker compose exec frontend npm run test`
- `docker compose exec frontend npm run lint`
- `docker compose exec frontend npm run typecheck`
- `docker compose exec frontend npm run docs:lint`

See the [root README](../README.md) for setup and architecture details.
