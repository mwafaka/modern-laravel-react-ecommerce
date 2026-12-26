#!/usr/bin/env sh
# Build (optionally) and smoke-test the production Compose stack in isolation.
#
# The script generates throwaway secrets in a temporary env file, starts the
# stack under a separate Compose project name and port, runs migrations, and
# verifies the gateway, SPA, docs, API, security headers, and a full
# cookie + CSRF + database round trip. Everything is removed on exit.
#
# Usage:
#   sh ./scripts/smoke-prod.sh
#
# Environment:
#   SMOKE_BUILD=0     skip building images (use pre-built APP_IMAGE/GATEWAY_IMAGE)
#   SMOKE_PORT=18080  host loopback port for the gateway
#   SMOKE_PROJECT=veyra-smoke  Compose project name
#   KEEP=1            leave the stack running for inspection
set -eu

cd "$(dirname "$0")/.."

SMOKE_PORT="${SMOKE_PORT:-18080}"
SMOKE_BUILD="${SMOKE_BUILD:-1}"
PROJECT="${SMOKE_PROJECT:-veyra-smoke}"
APP_IMAGE="${APP_IMAGE:-veyra-app:smoke}"
GATEWAY_IMAGE="${GATEWAY_IMAGE:-veyra-gateway:smoke}"

if ! command -v docker >/dev/null 2>&1; then
    echo "ERROR: Docker is required." >&2
    exit 1
fi

if ! command -v curl >/dev/null 2>&1; then
    echo "ERROR: curl is required." >&2
    exit 1
fi

if ! command -v openssl >/dev/null 2>&1; then
    echo "ERROR: openssl is required to generate throwaway secrets." >&2
    exit 1
fi

APP_KEY="base64:$(openssl rand -base64 32 | tr -d '\r\n')"
DB_PASSWORD="$(openssl rand -hex 16)"
DB_ROOT_PASSWORD="$(openssl rand -hex 16)"

ENV_FILE="$(mktemp "${TMPDIR:-/tmp}/veyra-smoke.XXXXXX.env")"
JAR="$(mktemp "${TMPDIR:-/tmp}/veyra-smoke-cookies.XXXXXX")"
REGISTER_BODY="$(mktemp "${TMPDIR:-/tmp}/veyra-smoke-register.XXXXXX.json")"

compose() {
    docker compose --env-file "$ENV_FILE" -f compose.prod.yaml -p "$PROJECT" "$@"
}

cleanup() {
    if [ "${KEEP:-0}" = "1" ]; then
        echo "Keeping the smoke stack running."
        echo "  Env file: $ENV_FILE"
        echo "  Stop with: docker compose --env-file $ENV_FILE -f compose.prod.yaml -p $PROJECT down -v"
    else
        compose down -v --remove-orphans >/dev/null 2>&1 || true
        rm -f "$ENV_FILE" "$JAR" "$REGISTER_BODY"
    fi
}
trap cleanup EXIT INT TERM

cat > "$ENV_FILE" <<EOF
APP_NAME=Veyra
APP_ENV=production
APP_KEY=$APP_KEY
APP_DEBUG=false
APP_URL=http://localhost:$SMOKE_PORT
APP_DOMAIN=localhost:$SMOKE_PORT
APP_PORT=$SMOKE_PORT
LOG_LEVEL=warning
# The smoke test runs over plain HTTP on localhost; production keeps the
# secure-cookie default (true) behind TLS.
SESSION_SECURE_COOKIE=false
DB_DATABASE=veyra
DB_USERNAME=veyra
DB_PASSWORD=$DB_PASSWORD
DB_ROOT_PASSWORD=$DB_ROOT_PASSWORD
TRUSTED_PROXIES=*
APP_IMAGE=$APP_IMAGE
GATEWAY_IMAGE=$GATEWAY_IMAGE
EOF

BASE="http://localhost:$SMOKE_PORT"

fail() {
    echo "FAIL: $1" >&2
    echo "--- app logs ---" >&2
    compose logs --tail=40 app >&2 || true
    echo "--- gateway logs ---" >&2
    compose logs --tail=40 gateway >&2 || true
    echo "--- mysql logs ---" >&2
    compose logs --tail=20 mysql >&2 || true
    exit 1
}

expect_status() {
    path="$1"
    expected="$2"
    status="$(curl -sS -o /dev/null -w '%{http_code}' "$BASE$path" 2>/dev/null || true)"
    if [ "$status" != "$expected" ]; then
        fail "GET $path returned ${status:-no response} (expected $expected)"
    fi
    echo "  ok  GET $path -> $status"
}

echo "Starting production stack on $BASE ..."
if [ "$SMOKE_BUILD" = "1" ]; then
    compose up -d --build --wait --wait-timeout 300
else
    compose up -d --no-build --wait --wait-timeout 300
fi

echo "Running migrations..."
compose run --rm app php artisan migrate --force >/dev/null

echo "Checking routes..."
expect_status /up 200
expect_status / 200
expect_status /products 200
expect_status /docs 200
expect_status /docs/openapi.yaml 200
expect_status /docs-assets/swagger-ui-bundle.js 200
expect_status /docs-assets/veyra-docs.css 200
expect_status /docs-assets/veyra-docs.js 200
expect_status /robots.txt 200
expect_status /healthz 200
expect_status /api/v1/products 200
expect_status /api/v1/does-not-exist 404
expect_status /storage/does-not-exist.jpg 404

echo "Checking security headers and cache policy..."
HEADERS="$(curl -sSI "$BASE/" 2>/dev/null || true)"
printf '%s\n' "$HEADERS" | grep -qi '^x-content-type-options: nosniff' || fail "missing X-Content-Type-Options on /"
printf '%s\n' "$HEADERS" | grep -qi '^x-frame-options: DENY' || fail "missing X-Frame-Options on /"
printf '%s\n' "$HEADERS" | grep -qi '^referrer-policy: strict-origin-when-cross-origin' || fail "missing Referrer-Policy on /"
CSP="$(printf '%s\n' "$HEADERS" | tr -d '\r' | sed -n 's/^[Cc]ontent-[Ss]ecurity-[Pp]olicy: //p')"
[ -n "$CSP" ] || fail "missing Content-Security-Policy on /"
printf '%s\n' "$CSP" | grep -q "script-src 'self';" || fail "CSP script-src must be 'self' only (no unsafe-inline/unsafe-eval)"
printf '%s\n' "$CSP" | grep -q "style-src 'self';" || fail "CSP style-src must be 'self'"
printf '%s\n' "$CSP" | grep -q "object-src 'none'" || fail "CSP must disable object-src"
printf '%s\n' "$CSP" | grep -q "frame-ancestors 'none'" || fail "CSP must deny framing"
printf '%s\n' "$HEADERS" | grep -qi '^cache-control: no-cache' || fail "index.html must be revalidated"
echo "  ok  security headers, strict CSP, and index cache policy"

echo "Checking CSRF, registration, and session cookies..."
curl -sS -c "$JAR" -o /dev/null "$BASE/sanctum/csrf-cookie" || fail "could not fetch /sanctum/csrf-cookie"
XSRF="$(awk '$6 == "XSRF-TOKEN" { print $7 }' "$JAR" | tail -n 1)"
[ -n "$XSRF" ] || fail "XSRF-TOKEN cookie was not set"
XSRF_DECODED="$(printf '%s' "$XSRF" | sed 's/%3D/=/g; s/%2B/+/g; s/%2F/\//g')"
EMAIL="smoke-$(date +%s)@veyra.test"
printf '{"name":"Smoke Test","email":"%s","password":"password123","password_confirmation":"password123"}' "$EMAIL" > "$REGISTER_BODY"
# Sanctum only starts a session for requests that look like they come from
# the SPA (a matching Origin or Referer), which a browser always sends.
REGISTER_STATUS="$(curl -sS -b "$JAR" -c "$JAR" -o /dev/null -w '%{http_code}' \
    -H 'Accept: application/json' \
    -H 'Content-Type: application/json' \
    -H "Origin: $BASE" \
    -H "Referer: $BASE/" \
    -H "X-XSRF-TOKEN: $XSRF_DECODED" \
    --data-binary "@$REGISTER_BODY" \
    "$BASE/api/v1/auth/register" 2>/dev/null || true)"
[ "$REGISTER_STATUS" = "201" ] || fail "register returned ${REGISTER_STATUS:-no response} (expected 201)"
ME_STATUS="$(curl -sS -b "$JAR" -o /dev/null -w '%{http_code}' \
    -H 'Accept: application/json' \
    -H "Origin: $BASE" \
    -H "Referer: $BASE/" \
    "$BASE/api/v1/auth/me" 2>/dev/null || true)"
[ "$ME_STATUS" = "200" ] || fail "authenticated /auth/me returned ${ME_STATUS:-no response} (expected 200)"
echo "  ok  CSRF + register + session cookie round trip"

echo "Checking per-client rate-limit bucketing through the edge client IP..."
# Registration regenerates the session, so read the refreshed CSRF cookie.
XSRF="$(awk '$6 == "XSRF-TOKEN" { print $7 }' "$JAR" | tail -n 1)"
[ -n "$XSRF" ] || fail "XSRF-TOKEN cookie missing after registration"
XSRF_DECODED="$(printf '%s' "$XSRF" | sed 's/%3D/=/g; s/%2B/+/g; s/%2F/\//g')"
register_attempt() {
    curl -sS -b "$JAR" -c "$JAR" -o /dev/null -w '%{http_code}' \
        -H 'Accept: application/json' \
        -H 'Content-Type: application/json' \
        -H "Origin: $BASE" \
        -H "Referer: $BASE/" \
        -H "X-Forwarded-For: $1" \
        -H "X-XSRF-TOKEN: $XSRF_DECODED" \
        --data-binary "@$REGISTER_BODY" \
        "$BASE/api/v1/auth/register" 2>/dev/null || true
}
# The edge proxy overwrites X-Forwarded-For with the browser IP. The gateway
# must pass it through unchanged; if it appended its own peer, Laravel would
# resolve the edge's Docker bridge address for everyone and the second client
# below would be throttled together with the first.
for _ in 1 2 3 4 5; do
    CLIENT_A_STATUS="$(register_attempt '203.0.113.10')"
    [ "$CLIENT_A_STATUS" = "422" ] || fail "client A register attempt returned ${CLIENT_A_STATUS:-no response} (expected 422)"
done
CLIENT_A_LIMIT="$(register_attempt '203.0.113.10')"
[ "$CLIENT_A_LIMIT" = "429" ] || fail "client A sixth attempt returned ${CLIENT_A_LIMIT:-no response} (expected 429)"
CLIENT_B_STATUS="$(register_attempt '203.0.113.20')"
[ "$CLIENT_B_STATUS" = "422" ] || fail "client B first attempt returned ${CLIENT_B_STATUS:-no response} (expected 422, would be 429 if gateway appended its peer)"
echo "  ok  per-client IP rate-limit buckets (A throttled at 6, B unaffected)"

echo "Production smoke test passed."
