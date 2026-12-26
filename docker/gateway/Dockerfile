# syntax=docker/dockerfile:1

# Build the React SPA with the same Node version used in development.
FROM node:24-alpine AS frontend-build

ENV CI=true

WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./
RUN npm run build

# Production gateway: Nginx serves the built SPA and self-hosted Swagger UI
# assets, proxies Laravel routes to PHP-FPM, and serves uploaded product images
# from the shared public storage volume.
FROM nginx:alpine AS production

COPY docker/gateway/production.conf /etc/nginx/conf.d/default.conf
COPY docker/gateway/security-headers.conf /etc/nginx/security-headers.conf
COPY docker/gateway/fastcgi-laravel.conf /etc/nginx/fastcgi-laravel.conf
COPY --from=frontend-build /app/dist/ /usr/share/nginx/html/
COPY backend/public/docs-assets/ /usr/share/nginx/html/docs-assets/

EXPOSE 80
