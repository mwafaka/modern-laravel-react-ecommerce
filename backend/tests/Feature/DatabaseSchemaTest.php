<?php

declare(strict_types=1);

use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderStatusHistory;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('builds the catalog, cart, and order graph with factories', function (): void {
    $customer = User::factory()->create();
    $category = Category::factory()->create();
    $product = Product::factory()->create([
        'category_id' => $category->id,
        'price_cents' => 12900,
        'stock_quantity' => 7,
    ]);
    ProductImage::factory()->create(['product_id' => $product->id, 'sort_order' => 1]);
    $cart = Cart::factory()->create(['user_id' => $customer->id]);
    $item = CartItem::factory()->create([
        'cart_id' => $cart->id,
        'product_id' => $product->id,
        'quantity' => 2,
    ]);
    $order = Order::factory()->create(['user_id' => $customer->id]);
    $orderItem = OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $product->id,
        'unit_price_cents' => 12900,
        'quantity' => 2,
        'line_total_cents' => 25800,
    ]);
    $history = OrderStatusHistory::factory()->create([
        'order_id' => $order->id,
        'changed_by_id' => $customer->id,
    ]);

    $product->load('category', 'images');
    $cart->load('items');
    $item->load('product');
    $order->load('items', 'statusHistory');
    $history->load('changedBy');
    $customer->load('cart', 'orders');

    expect($product->category->is($category))->toBeTrue();
    expect($product->images)->toHaveCount(1);
    expect($product->inStock())->toBeTrue();
    expect($cart->items)->toHaveCount(1);
    expect($item->product->is($product))->toBeTrue();
    expect($order->items)->toHaveCount(1);
    expect($orderItem->product?->is($product))->toBeTrue();
    expect($order->statusHistory)->toHaveCount(1);
    expect($history->changedBy?->is($customer))->toBeTrue();
    expect($customer->cart?->is($cart))->toBeTrue();
    expect($customer->orders)->toHaveCount(1);
});

it('cascades product deletes to images and cart items and nulls order item references', function (): void {
    $product = Product::factory()->create();
    $image = ProductImage::factory()->create(['product_id' => $product->id]);
    $cartItem = CartItem::factory()->create(['product_id' => $product->id]);
    $orderItem = OrderItem::factory()->create(['product_id' => $product->id]);

    $product->delete();

    expect(ProductImage::query()->find($image->id))->toBeNull();
    expect(CartItem::query()->find($cartItem->id))->toBeNull();
    expect($orderItem->fresh()?->product_id)->toBeNull();
});

it('prevents deleting a category that still has products', function (): void {
    $category = Category::factory()->create();
    Product::factory()->create(['category_id' => $category->id]);

    expect(fn () => $category->delete())->toThrow(QueryException::class);
});

it('normalizes user emails to lowercase', function (): void {
    $user = User::factory()->create(['email' => '  Maya@Example.COM ']);

    expect($user->email)->toBe('maya@example.com');
});
