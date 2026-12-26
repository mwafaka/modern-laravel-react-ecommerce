#!/usr/bin/env sh
# First-time (and repeatable) development setup for macOS, Linux, and WSL/Git Bash.
set -eu

cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null 2>&1; then
    echo "ERROR: Docker is required. Install Docker Desktop or Docker Engine with Compose v2." >&2
    exit 1
fi

if [ ! -f .env ]; then
    cp .env.example .env
    echo "Created .env from .env.example"
fi

echo "Building development images..."
docker compose build

if ! grep -qE '^APP_KEY=base64:.+' .env; then
    echo "Generating APP_KEY..."
    key="base64:$(docker compose run --rm --no-deps --entrypoint php app -r 'echo base64_encode(random_bytes(32));' | tr -d '\r\n')"
    if ! printf '%s' "$key" | grep -qE '^base64:[A-Za-z0-9+/=]+$'; then
        echo "ERROR: Failed to generate APP_KEY." >&2
        exit 1
    fi
    awk -v key="$key" '
        BEGIN { replaced = 0 }
        /^APP_KEY=/ { print "APP_KEY=" key; replaced = 1; next }
        { print }
        END { if (!replaced) print "APP_KEY=" key }
    ' .env > .env.tmp
    mv .env.tmp .env
    echo "Wrote APP_KEY to .env"
fi

echo "Starting services..."
docker compose up -d --wait --wait-timeout 240

echo "Syncing backend dependencies..."
docker compose exec -T app composer install --no-interaction --prefer-dist --no-progress

echo "Running database migrations..."
docker compose exec -T app php artisan migrate --force

echo "Seeding local demo data..."
docker compose exec -T app php artisan db:seed --force

echo "Preparing MySQL test database..."
docker compose exec -T mysql sh /docker-entrypoint-initdb.d/10-create-test-database.sh

cat <<'EOF'

Veyra is running.

  Storefront (Vite):  http://localhost:5173
  API (Nginx):        http://localhost:8080
  Health check:       http://localhost:8080/up
  MySQL (loopback):  127.0.0.1:3306

  Demo accounts (local only, password: "password"):
    Admin:     admin@veyra.test
    Customer:  customer@veyra.test

Useful commands:
  docker compose ps
  docker compose logs -f
  docker compose exec app php artisan test
  docker compose exec app composer test:mysql
  docker compose exec app php artisan app:create-admin
  docker compose exec frontend npm run test
EOF
