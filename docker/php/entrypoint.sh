#!/bin/sh
set -eu

if [ -z "${APP_KEY:-}" ]; then
    echo "ERROR: APP_KEY is not set." >&2
    echo "Run the setup script (scripts/setup.sh or scripts/setup.ps1) or add APP_KEY to .env, then start the stack again." >&2
    exit 1
fi

mkdir -p \
    storage/app/public \
    storage/framework/cache/data \
    storage/framework/sessions \
    storage/framework/views \
    storage/logs \
    bootstrap/cache

# Keep writable Laravel directories owned by the PHP-FPM worker user.
chown -R www-data:www-data storage bootstrap/cache 2>/dev/null || true

exec "$@"
