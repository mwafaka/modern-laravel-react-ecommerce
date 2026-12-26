<?php

declare(strict_types=1);

use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

/**
 * Count the database queries executed while one request is handled.
 *
 * Eloquent strict mode (enabled in testing by AppServiceProvider) already
 * fails on lazy-loaded relationships, so these budgets guard both against
 * N+1 regressions and against accidental extra queries per item.
 */
function countQueriesFor(Closure $callback): int
{
    DB::flushQueryLog();
    DB::enableQueryLog();

    try {
        $callback();
    } finally {
        $queries = DB::getQueryLog();
        DB::disableQueryLog();
        DB::flushQueryLog();
    }

    return count($queries);
}

it('serves public catalog pages with a constant query count regardless of product volume', function (): void {
    $categories = Category::factory()->count(3)->create();

    Product::factory()->count(24)->sequence(fn ($sequence) => [
        'category_id' => $categories[$sequence->index % 3]->id,
    ])->create()->each(function (Product $product): void {
        ProductImage::factory()->count(2)->create(['product_id' => $product->id]);
    });

    $listQueries = countQueriesFor(function (): void {
        $this->getJson('/api/v1/products?per_page=24')
            ->assertOk()
            ->assertJsonCount(24, 'data')
            ->assertJsonStructure(['data' => [['category' => ['id', 'name', 'slug'], 'images']]])
            ->assertJsonCount(2, 'data.0.images');
    });

    expect($listQueries)->toBeLessThanOrEqual(5, "public catalog list used {$listQueries} queries");

    $product = Product::query()->orderBy('id')->firstOrFail();

    $detailQueries = countQueriesFor(function () use ($product): void {
        $this->getJson("/api/v1/products/{$product->slug}")
            ->assertOk()
            ->assertJsonPath('data.id', $product->id)
            ->assertJsonCount(2, 'data.images');
    });

    expect($detailQueries)->toBeLessThanOrEqual(4, "public product detail used {$detailQueries} queries");
});

it('serves a customer cart and order history in a constant number of queries', function (): void {
    $customer = User::factory()->create();
    $cart = Cart::factory()->create(['user_id' => $customer->id]);

    $cartProducts = Product::factory()->count(4)->create();

    foreach ($cartProducts as $product) {
        ProductImage::factory()->count(2)->create(['product_id' => $product->id]);
        CartItem::factory()->create([
            'cart_id' => $cart->id,
            'product_id' => $product->id,
            'quantity' => 1,
        ]);
    }

    $cartQueries = countQueriesFor(function () use ($customer): void {
        $this->loginAs($customer)->fromSpa()->getJson('/api/v1/cart')
            ->assertOk()
            ->assertJsonCount(4, 'data.items');
    });

    expect($cartQueries)->toBeLessThanOrEqual(7, "cart used {$cartQueries} queries");

    $orders = Order::factory()->count(8)->create(['user_id' => $customer->id]);

    foreach ($orders as $order) {
        OrderItem::factory()->count(3)->create(['order_id' => $order->id, 'quantity' => 1]);
    }

    $historyQueries = countQueriesFor(function () use ($customer): void {
        $this->loginAs($customer)->fromSpa()->getJson('/api/v1/orders?per_page=8')
            ->assertOk()
            ->assertJsonCount(8, 'data')
            ->assertJsonPath('data.0.total_quantity', 3);
    });

    expect($historyQueries)->toBeLessThanOrEqual(6, "order history used {$historyQueries} queries");

    $order = Order::query()->where('user_id', $customer->id)->orderBy('id')->firstOrFail();
    $detailQueries = countQueriesFor(function () use ($customer, $order): void {
        $this->loginAs($customer)->fromSpa()->getJson("/api/v1/orders/{$order->id}")
            ->assertOk()
            ->assertJsonCount(3, 'data.items');
    });

    expect($detailQueries)->toBeLessThanOrEqual(8, "order detail used {$detailQueries} queries");
});

it('serves admin list, dashboard, and detail views with bounded query counts', function (): void {
    $admin = User::factory()->admin()->create();
    $customers = User::factory()->count(12)->create();
    $products = Product::factory()->count(12)->create();

    foreach ($products as $index => $product) {
        $product->stock_quantity = $index === 0 ? 2 : 40;
        $product->save();
        ProductImage::factory()->count(2)->create(['product_id' => $product->id]);
    }

    $orders = Order::factory()->count(12)->sequence(fn ($sequence) => [
        'user_id' => $customers[$sequence->index % $customers->count()]->id,
    ])->create();

    foreach ($orders as $index => $order) {
        foreach ($products->slice($index % 8, 2) as $product) {
            OrderItem::factory()->create([
                'order_id' => $order->id,
                'product_id' => $product->id,
                'product_name' => $product->name,
                'product_sku' => $product->sku,
                'unit_price_cents' => $product->price_cents,
                'quantity' => 1,
                'line_total_cents' => $product->price_cents,
            ]);
        }
    }

    $productListQueries = countQueriesFor(function () use ($admin): void {
        $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products?per_page=12')
            ->assertOk()
            ->assertJsonCount(12, 'data')
            ->assertJsonCount(2, 'data.0.images');
    });

    expect($productListQueries)->toBeLessThanOrEqual(6, "admin products list used {$productListQueries} queries");

    $firstProduct = Product::query()->orderBy('id')->firstOrFail();
    $productShowQueries = countQueriesFor(function () use ($admin, $firstProduct): void {
        $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/products/{$firstProduct->id}")
            ->assertOk()
            ->assertJsonCount(2, 'data.images');
    });

    expect($productShowQueries)->toBeLessThanOrEqual(6, "admin product detail used {$productShowQueries} queries");

    $orderListQueries = countQueriesFor(function () use ($admin): void {
        $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?per_page=12')
            ->assertOk()
            ->assertJsonCount(12, 'data')
            ->assertJsonPath('data.0.total_quantity', 2);
    });

    expect($orderListQueries)->toBeLessThanOrEqual(6, "admin orders list used {$orderListQueries} queries");

    $customerListQueries = countQueriesFor(function () use ($admin): void {
        $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers?per_page=12')
            ->assertOk()
            ->assertJsonCount(12, 'data');
    });

    expect($customerListQueries)->toBeLessThanOrEqual(5, "admin customers list used {$customerListQueries} queries");

    $firstCustomer = User::query()
        ->whereIn('id', $customers->modelKeys())
        ->orderBy('id')
        ->firstOrFail();
    $customerShowQueries = countQueriesFor(function () use ($admin, $firstCustomer): void {
        $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/customers/{$firstCustomer->id}")
            ->assertOk()
            ->assertJsonStructure(['data' => ['recent_orders']]);
    });

    expect($customerShowQueries)->toBeLessThanOrEqual(9, "admin customer detail used {$customerShowQueries} queries");

    $dashboardQueries = countQueriesFor(function () use ($admin): void {
        $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/dashboard')
            ->assertOk()
            ->assertJsonCount(5, 'data.recent_orders')
            ->assertJsonCount(1, 'data.low_stock');
    });

    expect($dashboardQueries)->toBeLessThanOrEqual(12, "admin dashboard used {$dashboardQueries} queries");
});
