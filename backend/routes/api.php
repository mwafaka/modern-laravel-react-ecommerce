<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\Admin\CategoryController as AdminCategoryController;
use App\Http\Controllers\Api\V1\Admin\CustomerController as AdminCustomerController;
use App\Http\Controllers\Api\V1\Admin\DashboardController as AdminDashboardController;
use App\Http\Controllers\Api\V1\Admin\OrderController as AdminOrderController;
use App\Http\Controllers\Api\V1\Admin\ProductController as AdminProductController;
use App\Http\Controllers\Api\V1\Admin\ProductImageController as AdminProductImageController;
use App\Http\Controllers\Api\V1\Auth\LoginController;
use App\Http\Controllers\Api\V1\Auth\LogoutController;
use App\Http\Controllers\Api\V1\Auth\MeController;
use App\Http\Controllers\Api\V1\Auth\RegisterController;
use App\Http\Controllers\Api\V1\Cart\CartController;
use App\Http\Controllers\Api\V1\Catalog\CategoryController as PublicCategoryController;
use App\Http\Controllers\Api\V1\Catalog\ProductController as PublicProductController;
use App\Http\Controllers\Api\V1\Checkout\CheckoutController;
use App\Http\Controllers\Api\V1\Orders\OrderController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes (v1)
|--------------------------------------------------------------------------
|
| Loaded with the "api" middleware group, Sanctum's stateful middleware and
| an /api/v1 prefix (see bootstrap/app.php).
|
*/

Route::middleware('throttle:api')->group(function (): void {
    Route::prefix('auth')->group(function (): void {
        Route::post('register', RegisterController::class)->middleware('throttle:register');
        Route::post('login', LoginController::class);
        Route::get('me', MeController::class)->middleware(['auth:sanctum', 'active']);
        // Logout intentionally omits the "active" middleware: a deactivated
        // account holding a session must still be able to invalidate it.
        Route::post('logout', LogoutController::class)->middleware('auth:sanctum');
    });

    // Public catalog
    Route::get('categories', PublicCategoryController::class);
    Route::get('products', [PublicProductController::class, 'index']);
    Route::get('products/{slug}', [PublicProductController::class, 'show']);

    // Authenticated customer and shared account routes
    Route::middleware(['auth:sanctum', 'active'])->group(function (): void {
        Route::get('cart', [CartController::class, 'index']);
        Route::post('cart/items', [CartController::class, 'storeItem']);
        Route::patch('cart/items/{cartItem}', [CartController::class, 'updateItem']);
        Route::delete('cart/items/{cartItem}', [CartController::class, 'destroyItem']);

        Route::post('checkout', CheckoutController::class)->middleware('throttle:checkout');

        Route::get('orders', [OrderController::class, 'index']);
        Route::get('orders/{order}', [OrderController::class, 'show']);
        Route::post('orders/{order}/cancel', [OrderController::class, 'cancel']);

        // Admin-only management
        Route::prefix('admin')->middleware('admin')->group(function (): void {
            Route::get('dashboard', AdminDashboardController::class);

            Route::get('categories', [AdminCategoryController::class, 'index']);
            Route::post('categories', [AdminCategoryController::class, 'store']);
            Route::get('categories/{category}', [AdminCategoryController::class, 'show']);
            Route::patch('categories/{category}', [AdminCategoryController::class, 'update']);
            Route::delete('categories/{category}', [AdminCategoryController::class, 'destroy']);

            Route::get('products', [AdminProductController::class, 'index']);
            Route::post('products', [AdminProductController::class, 'store']);
            Route::get('products/{product}', [AdminProductController::class, 'show']);
            Route::patch('products/{product}', [AdminProductController::class, 'update']);
            Route::delete('products/{product}', [AdminProductController::class, 'destroy']);
            Route::post('products/{product}/images', [AdminProductImageController::class, 'store']);
            Route::delete('products/{product}/images/{productImage}', [AdminProductImageController::class, 'destroy']);

            Route::get('orders', [AdminOrderController::class, 'index']);
            Route::get('orders/{order}', [AdminOrderController::class, 'show']);
            Route::patch('orders/{order}/status', [AdminOrderController::class, 'updateStatus']);

            Route::get('customers', [AdminCustomerController::class, 'index']);
            Route::get('customers/{user}', [AdminCustomerController::class, 'show']);
            Route::patch('customers/{user}', [AdminCustomerController::class, 'update']);
        });
    });
});
