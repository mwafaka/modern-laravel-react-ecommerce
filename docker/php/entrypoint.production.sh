#!/bin/sh
set -eu

if [ -z "${APP_KEY:-}" ]; then
    echo "ERROR: APP_KEY is not set." >&2
    exit 1
fi

if [ "${APP_ENV:-production}" = "production" ] && [ "${APP_DEBUG:-false}" = "true" ]; then
    echo "ERROR: APP_DEBUG must be false in production." >&2
    exit 1
fi

mkdir -p \
    storage/app/public \
    storage/framework/cache/data \
    storage/framework/sessions \
    storage/framework/views \
    storage/logs \
    bootstrap/cache

# Build runtime caches from the container's environment so values are never
# baked into the image. Each command clears its previous cache first.
php artisan config:cache
php artisan route:cache
php artisan view:cache

# Keep writable Laravel directories (including the mounted public storage
# volume) owned by the PHP-FPM worker user.
chown -R www-data:www-data storage bootstrap/cache 2>/dev/null || true

exec "$@"
