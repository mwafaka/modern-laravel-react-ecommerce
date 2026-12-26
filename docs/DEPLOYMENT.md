# Deployment and Operations

This runbook takes Veyra from a clean Linux server to a production deployment behind HTTPS, and covers day-two operations: migrations, backups, restores, rollbacks, monitoring, and troubleshooting.

It contains placeholders only. Never commit a real `.env.production`, private key, certificate, or password.

Related documents:

- [`ARCHITECTURE.md`](ARCHITECTURE.md#82-production) — production topology and design decisions
- [`API_CONVENTIONS.md`](API_CONVENTIONS.md) — REST contract and authentication flow
- [`ROADMAP.md`](ROADMAP.md) — phase plan and exit criteria

---

## 1. Production topology

```text
Internet
   │ HTTPS :443 (HSTS)
   ▼
Host TLS edge proxy (Caddy, Nginx + certbot, or cloud load balancer)
   │ HTTP http://127.0.0.1:8080, X-Forwarded-Proto: https
   ▼
gateway container (Nginx + built React SPA + Swagger UI assets)
   ├── /, /products, …   built SPA from dist/
   ├── /assets/*         content-hashed, immutable caching
   ├── /docs, /docs-assets/*, /docs/openapi.yaml
   ├── /storage/*        read-only mount of the shared public storage volume
   ├── /healthz          gateway liveness, no PHP or database involved
   ├── /api, /sanctum, /up, /docs → FastCGI → app:9000
   ▼
app container (PHP-FPM 8.4 + OPcache, immutable image, caches built at start)
   ▼
mysql container (MySQL 8.4, internal Docker network only, named volume)
```

Key properties of `compose.prod.yaml`:

- **Immutable code.** Neither `app` nor `gateway` bind-mounts the repository. Only the public image storage volume is mounted read-write into `app` and read-only into `gateway`.
- **No published database port.** MySQL has no `ports:` entry and sits on an `internal: true` Docker network. The `app` container is also only on that network and publishes no port.
- **Loopback-only gateway.** The gateway publishes `127.0.0.1:${APP_PORT:-8080}:80`, so the host TLS edge proxy is the only public entry point. Do not expose port 8080 in the firewall.
- **Healthchecks, restart policies, bounded logs.** Every service defines a healthcheck, uses `restart: unless-stopped`, and caps Docker `json-file` logs at 10 MB × 3 files per container.
- **Runtime configuration, not baked secrets.** The app image copies code and `docs/openapi.yaml`; `config:cache`, `route:cache`, and `view:cache` run at container start from the injected environment. `APP_KEY` and `APP_DEBUG=true` are rejected at startup.
- **Production hardening by default.** `APP_ENV=production`, `APP_DEBUG=false`, `LOG_CHANNEL=stderr`, `SESSION_SECURE_COOKIE=true`, database-backed sessions and cache, and production PHP/OPcache settings (`display_errors=Off`).
- **Trusted proxies and client IPs.** `TRUSTED_PROXIES=*` is the default in `compose.prod.yaml` because PHP-FPM is reachable only through the gateway on the internal network. Laravel's built-in `TrustProxies` middleware reads the setting from `backend/config/trustedproxy.php` and treats the immediate gateway caller as trusted, resolving the client IP from the right-most untrusted entry of `X-Forwarded-For`. The gateway forwards the edge proxy's `X-Forwarded-Proto`/`X-Forwarded-For`/`X-Forwarded-Host`/`X-Forwarded-Port` without appending its own peer address, so per-IP rate limiting is keyed by the browser IP reported by the edge rather than by the edge's Docker bridge address. When the header is absent (direct loopback smoke tests), it falls back to the connecting address. The edge must set `X-Forwarded-For` to the browser IP (Caddy does this by default; the Nginx example below overwrites it with `$remote_addr`). If you change the topology so PHP-FPM is reachable directly, set `TRUSTED_PROXIES` to the explicit gateway and edge proxy IPs instead of `*`.

---

## 2. Server prerequisites

Tested target: a fresh Ubuntu 24.04 LTS or Debian 12 VPS with:

- 2 vCPU / 2 GB RAM minimum (4 GB recommended for image builds)
- 25 GB SSD
- A DNS `A`/`AAAA` record for your domain pointing at the server (for example `veyra.example.com`)
- Inbound TCP 22 (or a custom SSH port), 80, and 443 allowed by the cloud firewall and `ufw`
- Outbound HTTPS allowed for OS updates, GHCR pulls, and certificate issuance

### 2.1 Provisioning (Ubuntu 24.04)

Run as a sudo-capable user. Replace `deploy` and `veyra.example.com` with your values.

```sh
# OS updates and basic tools
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y ca-certificates curl gnupg ufw unattended-upgrades openssl

# Automatic security updates
sudo dpkg-reconfigure -plow unattended-upgrades

# Firewall: SSH, HTTP (ACME + redirect), HTTPS. Never open 8080 or 3306.
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status

# Deployment user (skip if you already deploy as a non-root user)
sudo adduser --disabled-password --gecos "" deploy
sudo mkdir -p /home/deploy/.ssh
sudo cp ~/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
sudo chown -R deploy:deploy /home/deploy/.ssh
sudo chmod 700 /home/deploy/.ssh
sudo chmod 600 /home/deploy/.ssh/authorized_keys
sudo usermod -aG sudo deploy

# Docker Engine + Compose plugin (official Docker repository)
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | \
  sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker

# Let the deploy user run Docker without sudo
sudo usermod -aG docker deploy

# Application directory owned by the deploy user
sudo mkdir -p /srv/veyra
sudo chown deploy:deploy /srv/veyra
```

Log out and back in as `deploy` so the `docker` group membership applies, then verify:

```sh
docker version
docker compose version
```

> **Server sizing for image builds:** `docker compose ... build` compiles both the PHP dependencies and the React bundle. On a 2 GB server, add swap (for example a 2 GB swap file) or build in CI and deploy only prebuilt GHCR images (the default deploy workflow).

### 2.2 Local prerequisites for the smoke test

`scripts/smoke-prod.sh` is POSIX `sh` and needs `docker`, `curl`, and `openssl` locally. It works on Linux/macOS, WSL, and Windows via Git Bash (which supplies `sh`, `curl`, and `openssl`).

---

## 3. Production environment file

Start from the committed template:

```sh
cd /srv/veyra
cp .env.production.example .env.production
chmod 600 .env.production
```

Generate strong values and put them in `.env.production`:

```sh
printf 'APP_KEY=base64:%s\n' "$(openssl rand -base64 32)"
printf 'DB_PASSWORD=%s\n' "$(openssl rand -hex 24)"
printf 'DB_ROOT_PASSWORD=%s\n' "$(openssl rand -hex 24)"
```

Use hex (or another `[A-Za-z0-9]` alphabet) for database passwords. Docker Compose interpolation treats `$` specially in `.env` files, so avoid `$` in values or escape it as `$$`.

Required keys:

| Key | Example / guidance |
| --- | --- |
| `APP_NAME` | `Veyra` |
| `APP_ENV` | `production` (also set to `production` inside `compose.prod.yaml`) |
| `APP_KEY` | `base64:…` from `openssl rand -base64 32`; keep stable across restarts and deploys |
| `APP_DEBUG` | `false`; startup fails if `true` in production |
| `APP_URL` | `https://veyra.example.com` (no trailing slash, must match the public origin exactly) |
| `APP_DOMAIN` | `veyra.example.com` (host, optionally `host:port`; no scheme). Used for Sanctum stateful domains |
| `APP_PORT` | `8080`; loopback port the edge proxy forwards to |
| `LOG_LEVEL` | `warning` (or `info` while investigating) |
| `DB_DATABASE` | `veyra` |
| `DB_USERNAME` | `veyra` |
| `DB_PASSWORD` | strong random hex value |
| `DB_ROOT_PASSWORD` | different strong random hex value |
| `TRUSTED_PROXIES` | `*` for the default internal-network topology, or explicit IPs |
| `SESSION_SECURE_COOKIE` | `true` (default); only set `false` for a temporary plain-HTTP diagnostic |
| `APP_IMAGE` | `ghcr.io/OWNER/veyra-app:latest` (lowercase owner/org) |
| `GATEWAY_IMAGE` | `ghcr.io/OWNER/veyra-gateway:latest` |

Notes:

- `.env.production` is read by Compose for **interpolation**. Only variables listed under each service's `environment:` block in `compose.prod.yaml` are injected into containers. To introduce a new runtime variable, add it to both files.
- `APP_URL` and `APP_DOMAIN` must describe exactly what the browser sees (`https://` and host, including any nonstandard port). Sanctum only starts a session for requests whose `Origin`/`Referer` matches `SANCTUM_STATEFUL_DOMAINS`, and CORS only allows `CORS_ALLOWED_ORIGINS` (both derived from `APP_URL`/`APP_DOMAIN` in Compose).
- The production seeder refuses to run. Do not run `db:seed --force` in production; create the first administrator with `php artisan app:create-admin`.
- The local demo accounts (`admin@veyra.test`, `customer@veyra.test`) exist only in the development database.

---

## 4. First deployment

### 4.1 Manual first boot

From `/srv/veyra` (with `.env.production` and a copy of `compose.prod.yaml` in place):

```sh
# Pull published images (or build locally with `make prod-build`)
docker compose --env-file .env.production -f compose.prod.yaml pull app gateway
docker compose --env-file .env.production -f compose.prod.yaml up -d --no-build --wait --wait-timeout 300

# Create the schema
docker compose --env-file .env.production -f compose.prod.yaml run --rm app php artisan migrate --force

# Create the first administrator (interactive prompt)
docker compose --env-file .env.production -f compose.prod.yaml exec app php artisan app:create-admin

# Verify through the gateway
curl -fsS http://127.0.0.1:8080/healthz
curl -fsS http://127.0.0.1:8080/up
```

If GHCR packages are private, log in on the host first with a personal access token that has `read:packages`:

```sh
echo "<token>" | docker login ghcr.io -u <github-username> --password-stdin
```

The deploy workflow does this automatically with the job's `GITHUB_TOKEN`.

### 4.2 Continuous deployment with GitHub Actions

The deployment workflow is `.github/workflows/deploy.yml`. It is **manual only** (`workflow_dispatch`) and never runs on pull requests.

One-time GitHub setup:

1. Push the repository to GitHub. The CI workflow publishes `ghcr.io/<owner>/veyra-app` and `ghcr.io/<owner>/veyra-gateway` tagged with the commit SHA and `latest` (lowercase owner; packages may need to be made public or granted access to the repository in GitHub package settings).
2. Create a GitHub Environment named `production` under **Settings → Environments**. Add required reviewers and restrict deployment branches to `main` for approvals and branch protection.
3. Add environment secrets:
   - `DEPLOY_HOST` — server hostname or IP
   - `DEPLOY_USER` — SSH user (for example `deploy`)
   - `DEPLOY_SSH_KEY` — private key authorized on the server
   - `DEPLOY_KNOWN_HOSTS` — output of `ssh-keyscan -p 22 <host>` captured from a trusted network and verified against the server's host key fingerprint
   - `DEPLOY_PATH` — application directory on the server, for example `/srv/veyra`
4. Optional environment variable: `DEPLOY_PORT` (defaults to `22`).
5. On the server, ensure the application directory exists and contains `.env.production` (mode `600`). The deploy user must be in the `docker` group.

Run **Actions → Deploy production → Run workflow**. Leave `image_tag` empty to build and push images for the selected commit, then deploy. Enter an existing full 40-character lowercase commit SHA in `image_tag` (validated by the workflow) to redeploy or roll back to previously built images without rebuilding.

What the workflow does:

1. Builds and pushes both images tagged `:$GITHUB_SHA` and `:latest` to GHCR, using GitHub Actions layer cache.
2. Waits for the `production` environment approval.
3. Uploads `compose.prod.yaml` to `$DEPLOY_PATH` over SSH (SCP).
4. Logs the server into GHCR through stdin, then pulls both images using the resolved tag.
5. Runs the new `app` image as a one-off `php artisan migrate --force` (running the new image before the stack restarts).
6. Runs `docker compose ... up -d --no-build --wait --wait-timeout 180`.
7. Probes `http://127.0.0.1:8080/up` inside the gateway container and logs out of GHCR, even on failure.

---

## 5. TLS termination

Terminate TLS on the host (or a cloud load balancer) and forward HTTP to `127.0.0.1:8080`. The edge proxy must send `Host`, `X-Forwarded-Proto`, and `X-Forwarded-For` (the browser's address) so Laravel generates HTTPS URLs, sets secure cookies correctly, and applies per-IP rate limits to each visitor instead of lumping everyone behind the edge into one bucket.

### Option A — Caddy (automatic certificates, simplest)

```sh
sudo apt-get install -y caddy
```

`/etc/caddy/Caddyfile`:

```caddy
veyra.example.com {
    encode zstd gzip

    header Strict-Transport-Security "max-age=31536000; includeSubDomains" always
    header -Server

    reverse_proxy 127.0.0.1:8080
}
```

```sh
sudo systemctl reload caddy
curl -fsS https://veyra.example.com/up
```

Caddy provisions and renews certificates automatically (ports 80/443 must be reachable) and sets `X-Forwarded-Proto`, `X-Forwarded-Host`, and `X-Forwarded-For` to the direct client address.

> **Client IPs with another proxy or CDN in front.** Both examples above assume the browser connects directly to the edge, so they overwrite `X-Forwarded-For` with the direct client address. If you put a CDN or cloud load balancer in front of the edge, have the edge trust that provider's addresses (for example Caddy's `trusted_proxies` or Nginx `set_real_ip_from`/`real_ip_header`) so the real browser IP is preserved, and make sure every proxy in the chain is accounted for in `TRUSTED_PROXIES`. Never publish port 8080 beyond loopback: the gateway trusts the `X-Forwarded-*` headers it receives because only the edge can reach it.

### Option B — Nginx + certbot

```sh
sudo apt-get install -y nginx certbot python3-certbot-nginx
```

`/etc/nginx/sites-available/veyra`:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name veyra.example.com;

    location /.well-known/acme-challenge/ {
        root /var/www/html;
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    # Ubuntu 24.04 ships Nginx 1.24; the `http2 on;` directive requires 1.25.1+.
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name veyra.example.com;

    ssl_certificate     /etc/letsencrypt/live/veyra.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/veyra.example.com/privkey.pem;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    server_tokens off;

    # Matches the gateway/PHP upload limit (8 MB); keep edge and backend aligned.
    client_max_body_size 8m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        # Replace (do not append to) any client-supplied X-Forwarded-For so the
        # gateway/Laravel always see the real browser address for rate limits.
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Port 443;
        proxy_read_timeout 60s;
    }
}
```

```sh
sudo ln -s /etc/nginx/sites-available/veyra /etc/nginx/sites-enabled/veyra
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d veyra.example.com \
  --redirect --agree-tos -m you@example.com --no-eff-email
sudo certbot renew --dry-run
```

### HTTPS checklist

- `APP_URL` is `https://veyra.example.com`; `APP_DOMAIN` is `veyra.example.com`.
- `SESSION_SECURE_COOKIE=true`. After signing in through HTTPS, the `veyra-session` cookie shows `Secure; HttpOnly; SameSite=Lax` in browser dev tools.
- HSTS is emitted by the edge proxy, not by the gateway, so local loopback smoke tests are unaffected.
- Security headers from the gateway (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`) pass through the edge proxy. If you add `add_header` directives to Nginx, remember Nginx does not merge `add_header` from different levels; avoid overriding the proxied response headers unintentionally.
- Port `8080` is bound to loopback only and is not open in the firewall. Ports 80 and 443 are the only public ports.

---

## 6. Operations

All commands below run from the directory containing `compose.prod.yaml` and `.env.production`. With the `Makefile`, the same tasks are available as `make prod-build`, `make prod-up`, `make prod-down`, `make prod-logs`, and `make prod-migrate`.

```sh
COMPOSE="docker compose --env-file .env.production -f compose.prod.yaml"
```

### 6.1 Everyday commands

```sh
$COMPOSE ps                                   # health and status
$COMPOSE logs -f --tail=100 app gateway      # follow logs
$COMPOSE logs --tail=200 mysql
$COMPOSE exec app sh                          # shell inside app
$COMPOSE exec app php artisan about           # runtime environment summary
$COMPOSE restart app gateway                  # restart without rebuilding
$COMPOSE down                                 # stop, keep volumes
```

### 6.2 Logs and healthchecks

- Application logs go to stderr (`LOG_CHANNEL=stderr`) and are collected by Docker's `json-file` driver, capped at 10 MB per file and 3 files per container. For central log retention, forward container logs to your monitoring stack or configure the Docker `journald`/`syslog` driver.
- Health endpoints:
  - `GET http://127.0.0.1:8080/healthz` — gateway liveness. Returns `200 ok` even if PHP or MySQL is down, so use it to distinguish gateway failures from application/database failures.
  - `GET http://127.0.0.1:8080/up` — Laravel readiness, checked through FastCGI. Returns `200` only when the framework boots and can reach the database.
  - `docker compose ... ps` — Compose healthchecks: `app` checks PHP-FPM on `127.0.0.1:9000` (after waiting for MySQL); `gateway` checks `/healthz` (after `app` is healthy); `mysql` checks `mysqladmin ping`.
- Verify `APP_DEBUG` is false and `APP_ENV` is production: `$COMPOSE exec app php artisan about --only=environment`.
- Keep the server patched (`unattended-upgrades`) and rebuild/redeploy images regularly to pick up PHP, Node build-time, Nginx, and base-image updates.

### 6.3 Monitoring recommendations

At minimum, monitor from outside the host:

1. **HTTPS uptime and certificate expiry** against `https://<domain>/up` every 1–5 minutes (for example UptimeRobot, Better Stack, or a Prometheus blackbox exporter). Alert on non-200 and on certificate expiry under 14 days.
2. **Gateway liveness** `http://127.0.0.1:8080/healthz` via local host monitoring (systemd timer, node_exporter textfile collector).
3. **Host resources:** CPU, memory, disk usage for `/var/lib/docker` (Docker volumes and images), inode usage.
4. **Container state:** alert on `docker events` for `die`/`oom`/unhealthy containers, or scrape `docker ps` health status.
5. **Database size and backup success:** see below; alert on failed backups or missing fresh dump files.
6. **Log signals:** `401`/`403`/`419`/`429`/`5xx` rate spikes in gateway and app logs. The app emits structured exception details to stderr; never expose them publicly.

### 6.4 Migrations

Migrations are forward-only in production and run from the new image as a one-off command. The deploy workflow already does this; manually:

```sh
# 1. Back up the database first (section 7)
# 2. Pull the new images and confirm the app can boot with the new env
$COMPOSE pull app gateway
# 3. Run migrations using the new app image
$COMPOSE run --rm app php artisan migrate --force
# 4. Start the updated stack
$COMPOSE up -d --no-build --wait --wait-timeout 180
# 5. Verify
curl -fsS http://127.0.0.1:8080/up
```

Guidelines:

- Keep migrations backward-compatible for at least one release (expand/contract: add nullable columns/indexes first, deploy code, then clean up in a later release) so an old image can serve during a rolling restart or rollback.
- Never run `migrate:fresh`, `migrate:reset`, or `db:wipe` in production. The local seeder refuses to run when `APP_ENV=production`.
- Config, route, and view caches are rebuilt at container start, so no manual `config:cache` step is needed after changing `.env.production`; recreate the containers (`$COMPOSE up -d --force-recreate --no-build`) to apply env changes.

### 6.5 Backups

Two pieces of state must be backed up:

1. **MySQL data** in the `veyra-prod_mysql_data` volume.
2. **Uploaded product images** in the `veyra-prod_public_storage` volume (`app` writes via `/var/www/html/storage/app/public`; `gateway` reads via `/var/www/storage`).

Compose sets `name: veyra-prod`, so volume names are `veyra-prod_mysql_data` and `veyra-prod_public_storage` for the default project name. Confirm with `docker volume ls | grep veyra`.

#### Database dump

Use a consistent InnoDB snapshot (`--single-transaction`) and avoid putting passwords in shell history or process arguments by reading the container's environment inside `sh`:

```sh
mkdir -p /srv/veyra/backups
$COMPOSE exec -T mysql sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -u root --single-transaction --quick --routines --triggers --databases "$MYSQL_DATABASE"' \
  | gzip > /srv/veyra/backups/veyra-db-$(date +%F-%H%M).sql.gz
```

#### Public storage archive

```sh
docker run --rm \
  -v veyra-prod_public_storage:/data:ro \
  -v /srv/veyra/backups:/backup \
  alpine:3.22 \
  tar czf /backup/veyra-storage-$(date +%F-%H%M).tar.gz -C /data .
```

#### Scheduled backups

Example `/etc/cron.d/veyra-backups` (runs as `deploy` at 03:15 daily, keeps 14 days locally, logs to syslog):

```cron
15 3 * * * deploy cd /srv/veyra && \
  (docker compose --env-file .env.production -f compose.prod.yaml exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -u root --single-transaction --quick --routines --triggers --databases "$MYSQL_DATABASE"' | gzip > backups/veyra-db-$(date +\%F-\%H\%M).sql.gz) && \
  docker run --rm -v veyra-prod_public_storage:/data:ro -v /srv/veyra/backups:/backup alpine:3.22 tar czf /backup/veyra-storage-$(date +\%F-\%H\%M).tar.gz -C /data . && \
  find /srv/veyra/backups -type f -mtime +14 -delete
```

(Remember `%` is escaped as `\%` in crontab.) Also copy backups off the host (object storage, another region, or your backup provider) and encrypt them if they contain customer data. Test a restore before you rely on them.

#### Restore procedure

```sh
# 1. Stop the application and gateway to freeze writes and stop web traffic
$COMPOSE stop app gateway

# 2. Restore the database into the running MySQL container
gunzip -c /srv/veyra/backups/veyra-db-YYYY-MM-DD-HHMM.sql.gz | \
  $COMPOSE exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -u root'

# 3. Restore public storage (extract into the named volume)
docker run --rm \
  -v veyra-prod_public_storage:/data \
  -v /srv/veyra/backups:/backup:ro \
  alpine:3.22 \
  sh -c 'rm -rf /data/* && tar xzf /backup/veyra-storage-YYYY-MM-DD-HHMM.tar.gz -C /data'

# 4. Start and verify
$COMPOSE up -d --no-build --wait --wait-timeout 180
curl -fsS http://127.0.0.1:8080/up
```

Practice the restore periodically in an isolated copy of the stack (a separate project name and port) before performing it on production.

### 6.6 Rollback

Images are tagged with the full commit SHA and `latest`, and configuration is immutable per image, so rollback does not require a rebuild.

**Option A — deploy workflow (recommended):**

1. Find the last known-good commit SHA in **Actions → CI** / **Deploy production** history (or `docker image ls` on the host).
2. Run **Deploy production** with `image_tag` set to that SHA. The workflow skips the build job, pulls those images on the server, runs migrations (a no-op when the schema is unchanged), restarts, and health-checks `/up`.
3. Approve the `production` environment deployment.

**Option B — manual on the server:**

```sh
export APP_IMAGE="ghcr.io/OWNER/veyra-app:<previous-sha>"
export GATEWAY_IMAGE="ghcr.io/OWNER/veyra-gateway:<previous-sha>"
docker compose --env-file .env.production -f compose.prod.yaml pull app gateway
docker compose --env-file .env.production -f compose.prod.yaml run --rm app php artisan migrate --force
docker compose --env-file .env.production -f compose.prod.yaml up -d --no-build --wait --wait-timeout 180
curl -fsS http://127.0.0.1:8080/up
```

Notes:

- Exported `APP_IMAGE`/`GATEWAY_IMAGE` values override the `.env.production` entries for that shell session; update `.env.production` too if the rollback is permanent.
- Migrations are not automatically reversed. Prefer backward-compatible migrations; if a release made a destructive schema change, restore the matching database backup from before the release (section 6.5) instead of running `migrate:rollback` blindly.
- Keep at least the last few GHCR tags; do not delete package versions for the known-good releases.

---

## 7. Local verification and CI

### 7.1 Production Compose smoke test

`scripts/smoke-prod.sh` builds (unless `SMOKE_BUILD=0`) and starts the full production stack in an isolated Compose project with generated throwaway secrets, runs migrations, and verifies:

- `/up`, `/`, `/products` (SPA fallback), `/docs`, `/docs/openapi.yaml`, `/docs-assets/swagger-ui-bundle.js`, `/docs-assets/veyra-docs.css`, `/docs-assets/veyra-docs.js`, `/robots.txt`
- `/healthz` (gateway), `/api/v1/products` (public API), and 404s for unknown API routes and missing storage files
- security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, strict `Content-Security-Policy` with `script-src 'self'`, `style-src 'self'`, and `style-src-attr 'unsafe-inline'`) and `Cache-Control: no-cache` on `index.html`
- the full cookie + CSRF + registration + `/api/v1/auth/me` round trip through the gateway
- per-client registration rate-limit buckets using distinct `X-Forwarded-For` client addresses: the first client is throttled (`429`) after six attempts while a second client is still validated (`422`), proving the gateway forwards the edge client IP instead of collapsing everyone behind one proxy address

```sh
# POSIX shells (Linux, macOS, WSL)
sh ./scripts/smoke-prod.sh

# Windows (Git Bash), from the repository root
sh ./scripts/smoke-prod.sh
```

Useful variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `SMOKE_BUILD` | `1` | Set `0` to reuse prebuilt `APP_IMAGE`/`GATEWAY_IMAGE` (used in CI after Buildx) |
| `SMOKE_PORT` | `18080` | Loopback port for the isolated stack |
| `SMOKE_PROJECT` | `veyra-smoke` | Compose project name; containers/volumes are prefixed with it |
| `KEEP` | `0` | Set `1` to leave the stack running for inspection; the script prints the temp env file path and teardown command |

The script creates temporary files under `$TMPDIR`, writes random `APP_KEY`/database passwords, sets `SESSION_SECURE_COOKIE=false` for its plain-HTTP localhost test only, and always tears down with `down -v` unless `KEEP=1`.

### 7.2 GitHub Actions CI

`.github/workflows/ci.yml` runs on pushes and pull requests to `main` (and manually):

| Job | What it verifies |
| --- | --- |
| `backend` | Composer install with cache; Pint (`composer lint`); Larastan level 8 (`composer analyse`); Pest suite on in-memory SQLite (`composer test`) |
| `backend-mysql` | MySQL 8.4 service; maps the Compose hostname `mysql` to loopback; Pest parity suite on MySQL (`composer test:mysql`) |
| `frontend` | Node 24; `npm ci`; Prettier check, ESLint, `tsc`, Redocly OpenAPI lint, Vitest, production Vite build |
| `docker` | Builds both production images with Buildx and GHA cache, then runs `SMOKE_BUILD=0 sh ./scripts/smoke-prod.sh` with the built `veyra-app:ci` / `veyra-gateway:ci` images |

The Docker job runs only after backend, MySQL parity, and frontend jobs pass. Workflow YAML is linted with `actionlint` during development.

---

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Gateway returns `502 Bad Gateway` for `/api/*` or `/up` | `app` not running/healthy, startup failed (for example missing `APP_KEY`, `APP_DEBUG=true`, failed `config:cache`) | `$COMPOSE ps`, then `$COMPOSE logs app`; fix `.env.production` and restart |
| `419 csrf_token_mismatch` or login doesn't persist | Origin mismatch: `APP_URL`/`APP_DOMAIN` don't match the public host/port, or the edge proxy doesn't forward `X-Forwarded-Proto: https` so secure cookies aren't sent over HTTP | Align `APP_URL`/`APP_DOMAIN` with the browser origin; ensure the edge sets `X-Forwarded-Proto` and forwards `Host`; recreate containers |
| Session cookie lacking `Secure` over HTTPS | `SESSION_SECURE_COOKIE=false` override or TLS not terminated before the gateway | Set `SESSION_SECURE_COOKIE=true`, terminate TLS at the edge, verify `APP_URL` uses `https://` |
| Upload returns `413 Request Entity Too Large` | Upload exceeds the 8 MB edge/gateway limit (or PHP limits) | Adjust `client_max_body_size` at the edge and gateway (`docker/gateway/production.conf`), and PHP `upload_max_filesize`/`post_max_size`, then rebuild/redeploy |
| Product images 404 under `/storage/...` | File not on the shared `public_storage` volume, or gateway mount missing | Check `$COMPOSE exec app ls -la storage/app/public`; recreate stack so both services mount `veyra-prod_public_storage` |
| `/up` fails while `/healthz` is `200` | MySQL unreachable/unhealthy or migrations missing | `$COMPOSE ps mysql`, `$COMPOSE logs mysql`; run migrations |
| `app` exits immediately with `APP_KEY is not set` / `APP_DEBUG must be false` | Startup guard intentionally rejects unsafe production config | Set a valid `APP_KEY` (`base64:` + 32 random bytes) and `APP_DEBUG=false` |
| Containers restart repeatedly or host runs out of disk | Disk full from images/logs/volumes, or OOM | `df -h`, `docker system df`, prune unused images/build cache; logs are capped at 10 MB × 3 per container |
| GHCR pull denied on server | Private package or expired token | Make package public or log in with a token that has `read:packages`; deploy workflow uses `GITHUB_TOKEN` with `packages: read` |

Useful diagnostics:

```sh
$COMPOSE ps
$COMPOSE logs --tail=200 app gateway mysql
$COMPOSE exec app php artisan about --only=environment
$COMPOSE exec app php artisan route:list --path=api/v1
curl -sSI http://127.0.0.1:8080/ | sed -n '1,20p'
```

---

## 9. Security and release checklist

Before opening production traffic:

- [ ] `.env.production` has a unique `APP_KEY` (never reused from development) and strong, unique database passwords; mode `600`, owned by the deploy user.
- [ ] `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL=https://…`, `APP_DOMAIN` matches, `SESSION_SECURE_COOKIE=true`.
- [ ] `compose.prod.yaml` has no bind mounts, no published MySQL/9000 ports, and the gateway is bound to `127.0.0.1`.
- [ ] Firewall allows only SSH/80/443; `8080` and `3306` are not publicly reachable.
- [ ] TLS certificate is valid, auto-renewal is configured, HSTS is emitted at the edge.
- [ ] First admin was created with `app:create-admin`; demo accounts are absent.
- [ ] Backups run and a restore has been tested.
- [ ] GitHub `production` environment requires approval and restricts branches; SSH host key is pinned via `DEPLOY_KNOWN_HOSTS`.
- [ ] Uptime, certificate, health, and disk monitoring are configured.
- [ ] CI is green for the release commit and `scripts/smoke-prod.sh` passes on the built images.
