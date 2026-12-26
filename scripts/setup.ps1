# First-time (and repeatable) development setup for Windows PowerShell.
$ErrorActionPreference = 'Stop'

Set-Location (Join-Path $PSScriptRoot '..')
$projectRoot = (Get-Location).Path
$envPath = Join-Path $projectRoot '.env'

function Invoke-Compose {
    param([Parameter(ValueFromRemainingArguments = $true)][string[]]$ComposeArgs)

    & docker compose @ComposeArgs
    if ($LASTEXITCODE -ne 0) {
        throw "docker compose $($ComposeArgs -join ' ') failed with exit code $LASTEXITCODE"
    }
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker is required. Install Docker Desktop or Docker Engine with Compose v2.'
}

if (-not (Test-Path $envPath)) {
    Copy-Item (Join-Path $projectRoot '.env.example') $envPath
    Write-Host 'Created .env from .env.example'
}

$envContent = [System.IO.File]::ReadAllText($envPath)
$hasKey = [regex]::IsMatch($envContent, '(?m)^APP_KEY=base64:.+')

if (-not $hasKey) {
    Write-Host 'Generating APP_KEY...'
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($bytes)
    } finally {
        $rng.Dispose()
    }
    $key = 'base64:' + [Convert]::ToBase64String($bytes)

    $envContent = if ([regex]::IsMatch($envContent, '(?m)^APP_KEY=')) {
        [regex]::Replace($envContent, '(?m)^APP_KEY=.*$', "APP_KEY=$key")
    } else {
        $envContent.TrimEnd() + "`nAPP_KEY=$key`n"
    }

    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($envPath, $envContent, $utf8NoBom)
    Write-Host 'Wrote APP_KEY to .env'
}

Write-Host 'Building development images...'
Invoke-Compose build

Write-Host 'Starting services...'
Invoke-Compose up -d --wait --wait-timeout 240

Write-Host 'Syncing backend dependencies...'
Invoke-Compose exec -T app composer install --no-interaction --prefer-dist --no-progress

Write-Host 'Running database migrations...'
Invoke-Compose exec -T app php artisan migrate --force

Write-Host 'Seeding local demo data...'
Invoke-Compose exec -T app php artisan db:seed --force

Write-Host 'Preparing MySQL test database...'
Invoke-Compose exec -T mysql sh /docker-entrypoint-initdb.d/10-create-test-database.sh

Write-Host @'

Veyra is running.

  Storefront (Vite):  http://localhost:5173
  API (Nginx):        http://localhost:8080
  Health check:       http://localhost:8080/up
  MySQL (loopback):   127.0.0.1:3306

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
'@
