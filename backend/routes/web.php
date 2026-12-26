<?php

declare(strict_types=1);

use App\Http\Controllers\Web\DocsController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Web Routes
|--------------------------------------------------------------------------
|
| The API is stateless from the browser's point of view and all application
| endpoints live in routes/api.php under /api/v1. The web middleware group
| is still required by Sanctum's stateful SPA session and CSRF handling.
|
| Framework-level routes used by the SPA:
|   - GET /up                    Laravel health endpoint (bootstrap/app.php)
|   - GET /sanctum/csrf-cookie   Laravel Sanctum CSRF cookie
|
| Public API documentation:
|   - GET /docs                  Swagger UI rendered by Laravel
|   - GET /docs/openapi.yaml     Authoritative OpenAPI 3.1 contract
|
*/

Route::get('/docs', [DocsController::class, 'show'])->name('docs');
Route::get('/docs/openapi.yaml', [DocsController::class, 'spec'])->name('docs.spec');
