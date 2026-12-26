<?php

declare(strict_types=1);

use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('rejects guests from every cart endpoint', function (): void {
    $item = CartItem::factory()->create();

    $this->getJson('/api/v1/cart')
        ->assertUnauthorized()
        ->assertJsonPath('code', 'unauthenticated');

    $this->postJson('/api/v1/cart/items', ['product_id' => $item->product_id, 'quantity' => 1])
        ->assertUnauthorized();

    $this->patchJson("/api/v1/cart/items/{$item->id}", ['quantity' => 2])
        ->assertUnauthorized();

    $this->deleteJson("/api/v1/cart/items/{$item->id}")
        ->assertUnauthorized();
});

it('rejects deactivated accounts from cart endpoints', function (): void {
    $user = User::factory()->inactive()->create();

    $this->loginAs($user)->fromSpa()->getJson('/api/v1/cart')
        ->assertForbidden()
        ->assertJsonPath('code', 'account_disabled');
});

it('lazily creates and returns an empty cart with zero totals', function (): void {
    $user = User::factory()->create();

    $response = $this->loginAs($user)->fromSpa()->getJson('/api/v1/cart')
        ->assertOk()
        ->assertJsonPath('data.items', [])
        ->assertJsonPath('data.line_count', 0)
        ->assertJsonPath('data.total_quantity', 0)
        ->assertJsonPath('data.has_unavailable_items', false)
        ->assertJsonPath('data.subtotal_cents', 0)
        ->assertJsonPath('data.shipping_total_cents', 0)
        ->assertJsonPath('data.total_cents', 0)
        ->assertJsonPath('data.free_shipping_threshold_cents', 10000)
        ->assertJsonPath('data.currency', 'USD');

    $cartId = $response->json('data.id');

    expect(Cart::query()->where('user_id', $user->id)->count())->toBe(1);

    $this->loginAs($user)->fromSpa()->getJson('/api/v1/cart')
        ->assertOk()
        ->assertJsonPath('data.id', $cartId);

    expect(Cart::query()->where('user_id', $user->id)->count())->toBe(1);
});

it('adds items using current server prices and sums quantities for existing lines', function (): void {
    $user = User::factory()->create();
    $product = Product::factory()->create([
        'name' => 'Aria Desk Lamp',
        'price_cents' => 12900,
        'compare_at_price_cents' => 15900,
        'stock_quantity' => 10,
    ]);
    ProductImage::factory()->create([
        'product_id' => $product->id,
        'path' => 'products/lamp.webp',
        'sort_order' => 0,
    ]);

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/cart/items', [
        'product_id' => $product->id,
        'quantity' => 2,
        // Attempts to influence money values must be ignored.
        'price_cents' => 1,
        'unit_price_cents' => 1,
        'line_total_cents' => 1,
    ])
        ->assertCreated()
        ->assertJsonPath('data.line_count', 1)
        ->assertJsonPath('data.total_quantity', 2)
        ->assertJsonPath('data.has_unavailable_items', false)
        ->assertJsonPath('data.subtotal_cents', 25800)
        ->assertJsonPath('data.shipping_total_cents', 0)
        ->assertJsonPath('data.total_cents', 25800)
        ->assertJsonPath('data.items.0.quantity', 2)
        ->assertJsonPath('data.items.0.unit_price_cents', 12900)
        ->assertJsonPath('data.items.0.line_total_cents', 25800)
        ->assertJsonPath('data.items.0.available', true)
        ->assertJsonPath('data.items.0.issue', null)
        ->assertJsonPath('data.items.0.product.id', $product->id)
        ->assertJsonPath('data.items.0.product.name', 'Aria Desk Lamp')
        ->assertJsonPath('data.items.0.product.slug', $product->slug)
        ->assertJsonPath('data.items.0.product.price_cents', 12900)
        ->assertJsonPath('data.items.0.product.compare_at_price_cents', 15900)
        ->assertJsonPath('data.items.0.product.stock_quantity', 10)
        ->assertJsonPath('data.items.0.product.is_active', true)
        ->assertJsonPath('data.items.0.product.primary_image_url', '/storage/products/lamp.webp');

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/cart/items', [
        'product_id' => $product->id,
        'quantity' => 3,
    ])
        ->assertCreated()
        ->assertJsonPath('data.line_count', 1)
        ->assertJsonPath('data.total_quantity', 5)
        ->assertJsonPath('data.items.0.quantity', 5)
        ->assertJsonPath('data.items.0.line_total_cents', 64500)
        ->assertJsonPath('data.subtotal_cents', 64500);

    expect(CartItem::query()->count())->toBe(1);
});

it('recalculates cart prices when the product price changes', function (): void {
    $user = User::factory()->create();
    $product = Product::factory()->create(['price_cents' => 2000, 'stock_quantity' => 5]);
    $cart = Cart::factory()->create(['user_id' => $user->id]);
    CartItem::factory()->create([
        'cart_id' => $cart->id,
        'product_id' => $product->id,
        'quantity' => 2,
    ]);

    $product->price_cents = 2500;
    $product->save();

    $this->loginAs($user)->fromSpa()->getJson('/api/v1/cart')
        ->assertOk()
        ->assertJsonPath('data.items.0.unit_price_cents', 2500)
        ->assertJsonPath('data.items.0.line_total_cents', 5000)
        ->assertJsonPath('data.subtotal_cents', 5000)
        ->assertJsonPath('data.shipping_total_cents', 800)
        ->assertJsonPath('data.total_cents', 5800);
});

it('applies flat shipping below the threshold, free shipping at the threshold, and excludes unavailable lines', function (): void {
    $user = User::factory()->create();
    $cart = Cart::factory()->create(['user_id' => $user->id]);

    $available = Product::factory()->create(['name' => 'Ceramic Mug', 'price_cents' => 2000, 'stock_quantity' => 5]);
    $shortStock = Product::factory()->create(['name' => 'Linen Throw', 'price_cents' => 3000, 'stock_quantity' => 2]);
    $inactive = Product::factory()->create(['name' => 'Old Poster', 'price_cents' => 1000, 'stock_quantity' => 10, 'is_active' => false]);
    $soldOut = Product::factory()->create(['name' => 'Glass Vase', 'price_cents' => 1000, 'stock_quantity' => 0]);

    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $available->id, 'quantity' => 2]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $shortStock->id, 'quantity' => 3]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $inactive->id, 'quantity' => 1]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $soldOut->id, 'quantity' => 1]);

    $response = $this->loginAs($user)->fromSpa()->getJson('/api/v1/cart')
        ->assertOk()
        ->assertJsonPath('data.line_count', 4)
        ->assertJsonPath('data.total_quantity', 7)
        ->assertJsonPath('data.has_unavailable_items', true)
        ->assertJsonPath('data.subtotal_cents', 4000)
        ->assertJsonPath('data.shipping_total_cents', 800)
        ->assertJsonPath('data.total_cents', 4800)
        ->assertJsonPath('data.items.0.available', true)
        ->assertJsonPath('data.items.0.issue', null)
        ->assertJsonPath('data.items.1.available', false)
        ->assertJsonPath('data.items.1.unit_price_cents', 3000)
        ->assertJsonPath('data.items.1.line_total_cents', 9000)
        ->assertJsonPath('data.items.1.issue', 'Only 2 units of "Linen Throw" are available.')
        ->assertJsonPath('data.items.2.available', false)
        ->assertJsonPath('data.items.2.issue', '"Old Poster" is no longer available.')
        ->assertJsonPath('data.items.3.available', false)
        ->assertJsonPath('data.items.3.issue', '"Glass Vase" is out of stock.');

    expect($response->json('data.items.1.available'))->toBeFalse();

    // Subtotal moves to the free shipping threshold (10000 cents).
    $product = Product::factory()->create(['price_cents' => 10000, 'stock_quantity' => 2]);
    $cart->items()->delete();
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $product->id, 'quantity' => 1]);

    $this->loginAs($user)->fromSpa()->getJson('/api/v1/cart')
        ->assertOk()
        ->assertJsonPath('data.subtotal_cents', 10000)
        ->assertJsonPath('data.shipping_total_cents', 0)
        ->assertJsonPath('data.total_cents', 10000);

    // One cent below the threshold keeps flat shipping.
    $product->price_cents = 9999;
    $product->save();

    $this->loginAs($user)->fromSpa()->getJson('/api/v1/cart')
        ->assertOk()
        ->assertJsonPath('data.subtotal_cents', 9999)
        ->assertJsonPath('data.shipping_total_cents', 800)
        ->assertJsonPath('data.total_cents', 10799);
});

it('returns zero subtotal, shipping, and total when every line is unavailable', function (): void {
    $user = User::factory()->create();
    $cart = Cart::factory()->create(['user_id' => $user->id]);
    $inactive = Product::factory()->inactive()->create(['price_cents' => 5000, 'stock_quantity' => 10]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $inactive->id, 'quantity' => 2]);

    $this->loginAs($user)->fromSpa()->getJson('/api/v1/cart')
        ->assertOk()
        ->assertJsonPath('data.line_count', 1)
        ->assertJsonPath('data.total_quantity', 2)
        ->assertJsonPath('data.has_unavailable_items', true)
        ->assertJsonPath('data.subtotal_cents', 0)
        ->assertJsonPath('data.shipping_total_cents', 0)
        ->assertJsonPath('data.total_cents', 0)
        ->assertJsonPath('data.items.0.line_total_cents', 10000)
        ->assertJsonPath('data.items.0.available', false);
});

it('rejects adding inactive, missing, or out-of-stock products with insufficient_stock', function (string $productState): void {
    $user = User::factory()->create();
    $productId = 999999;

    if ($productState !== 'missing') {
        $product = $productState === 'inactive'
            ? Product::factory()->inactive()->create()
            : Product::factory()->outOfStock()->create();
        $productId = $product->id;
    }

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/cart/items', [
        'product_id' => $productId,
        'quantity' => 1,
    ])
        ->assertStatus(409)
        ->assertJsonPath('code', 'insufficient_stock')
        ->assertJsonMissingPath('data')
        ->assertJsonValidationErrors(['product_id']);

    expect(CartItem::query()->count())->toBe(0);
})->with([
    'inactive product' => ['inactive'],
    'out of stock product' => ['out_of_stock'],
    'missing product' => ['missing'],
]);

it('rejects adding more than available stock or more than 99 units', function (): void {
    $user = User::factory()->create();
    $product = Product::factory()->create(['name' => 'Aria Desk Lamp', 'stock_quantity' => 2]);

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/cart/items', [
        'product_id' => $product->id,
        'quantity' => 3,
    ])
        ->assertStatus(409)
        ->assertJsonPath('code', 'insufficient_stock')
        ->assertJsonPath('message', 'Only 2 units of "Aria Desk Lamp" are available.')
        ->assertJsonPath('errors.quantity.0', 'Only 2 units of "Aria Desk Lamp" are available.');

    expect(CartItem::query()->count())->toBe(0);

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/cart/items', [
        'product_id' => $product->id,
        'quantity' => 2,
    ])->assertCreated();

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/cart/items', [
        'product_id' => $product->id,
        'quantity' => 1,
    ])
        ->assertStatus(409)
        ->assertJsonPath('code', 'insufficient_stock')
        ->assertJsonValidationErrors(['quantity']);

    expect(CartItem::query()->first()?->quantity)->toBe(2);

    $bulk = Product::factory()->create(['name' => 'Bulk Paper', 'stock_quantity' => 200]);

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/cart/items', [
        'product_id' => $bulk->id,
        'quantity' => 60,
    ])->assertCreated();

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/cart/items', [
        'product_id' => $bulk->id,
        'quantity' => 40,
    ])
        ->assertStatus(409)
        ->assertJsonPath('code', 'insufficient_stock')
        ->assertJsonValidationErrors(['quantity']);

    expect(CartItem::query()->where('product_id', $bulk->id)->value('quantity'))->toBe(60);
});

it('validates add-item input', function (array $body, string $field): void {
    $user = User::factory()->create();
    $product = Product::factory()->create(['stock_quantity' => 10]);

    $body = array_map(static fn (mixed $value): mixed => $value === '@product' ? $product->id : $value, $body);

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/cart/items', $body)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonValidationErrors([$field]);

    expect(CartItem::query()->count())->toBe(0);
})->with([
    'missing product' => [['quantity' => 1], 'product_id'],
    'non-integer product' => [['product_id' => 'abc', 'quantity' => 1], 'product_id'],
    'missing quantity' => [['product_id' => '@product'], 'quantity'],
    'zero quantity' => [['product_id' => '@product', 'quantity' => 0], 'quantity'],
    'negative quantity' => [['product_id' => '@product', 'quantity' => -1], 'quantity'],
    'quantity above 99' => [['product_id' => '@product', 'quantity' => 100], 'quantity'],
    'non-integer quantity' => [['product_id' => '@product', 'quantity' => 'two'], 'quantity'],
]);

it('updates the absolute quantity of an owned cart line and rejects stock conflicts', function (): void {
    $user = User::factory()->create();
    $product = Product::factory()->create(['name' => 'Aria Desk Lamp', 'price_cents' => 1500, 'stock_quantity' => 4]);
    $cart = Cart::factory()->create(['user_id' => $user->id]);
    $item = CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $product->id, 'quantity' => 1]);

    $this->loginAs($user)->fromSpa()->patchJson("/api/v1/cart/items/{$item->id}", ['quantity' => 4])
        ->assertOk()
        ->assertJsonPath('data.items.0.quantity', 4)
        ->assertJsonPath('data.items.0.line_total_cents', 6000)
        ->assertJsonPath('data.subtotal_cents', 6000)
        ->assertJsonPath('data.shipping_total_cents', 800)
        ->assertJsonPath('data.total_cents', 6800);

    $this->loginAs($user)->fromSpa()->patchJson("/api/v1/cart/items/{$item->id}", ['quantity' => 5])
        ->assertStatus(409)
        ->assertJsonPath('code', 'insufficient_stock')
        ->assertJsonPath('errors.quantity.0', 'Only 4 units of "Aria Desk Lamp" are available.');

    expect($item->fresh()?->quantity)->toBe(4);

    $product->is_active = false;
    $product->save();

    $this->loginAs($user)->fromSpa()->patchJson("/api/v1/cart/items/{$item->id}", ['quantity' => 1])
        ->assertStatus(409)
        ->assertJsonPath('code', 'insufficient_stock')
        ->assertJsonPath('errors.quantity.0', '"Aria Desk Lamp" is no longer available.');

    expect($item->fresh()?->quantity)->toBe(4);
});

it('validates update-item quantity', function (array $body, string $field): void {
    $user = User::factory()->create();
    $cart = Cart::factory()->create(['user_id' => $user->id]);
    $item = CartItem::factory()->create(['cart_id' => $cart->id, 'quantity' => 1]);

    $this->loginAs($user)->fromSpa()->patchJson("/api/v1/cart/items/{$item->id}", $body)
        ->assertUnprocessable()
        ->assertJsonValidationErrors([$field]);

    expect($item->fresh()?->quantity)->toBe(1);
})->with([
    'missing quantity' => [[], 'quantity'],
    'zero quantity' => [['quantity' => 0], 'quantity'],
    'quantity above 99' => [['quantity' => 100], 'quantity'],
    'non-integer quantity' => [['quantity' => 'many'], 'quantity'],
]);

it('forbids updating or removing another user\'s cart item', function (): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $cart = Cart::factory()->create(['user_id' => $owner->id]);
    $item = CartItem::factory()->create(['cart_id' => $cart->id, 'quantity' => 1]);

    $this->loginAs($other)->fromSpa()->patchJson("/api/v1/cart/items/{$item->id}", ['quantity' => 2])
        ->assertForbidden()
        ->assertJsonPath('code', 'forbidden')
        ->assertJsonMissingPath('data');

    $this->loginAs($other)->fromSpa()->deleteJson("/api/v1/cart/items/{$item->id}")
        ->assertForbidden()
        ->assertJsonPath('code', 'forbidden');

    expect($item->fresh()?->quantity)->toBe(1);
});

it('returns 404 when updating or removing a missing cart item', function (): void {
    $user = User::factory()->create();

    $this->loginAs($user)->fromSpa()->patchJson('/api/v1/cart/items/999999', ['quantity' => 2])
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');

    $this->loginAs($user)->fromSpa()->deleteJson('/api/v1/cart/items/999999')
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');
});

it('removes an owned cart line and returns the refreshed cart with 200', function (): void {
    $user = User::factory()->create();
    $keep = Product::factory()->create(['price_cents' => 12000, 'stock_quantity' => 5]);
    $drop = Product::factory()->create(['price_cents' => 3000, 'stock_quantity' => 5]);
    $cart = Cart::factory()->create(['user_id' => $user->id]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $keep->id, 'quantity' => 1]);
    $dropItem = CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $drop->id, 'quantity' => 2]);

    $this->loginAs($user)->fromSpa()->deleteJson("/api/v1/cart/items/{$dropItem->id}")
        ->assertOk()
        ->assertJsonPath('data.line_count', 1)
        ->assertJsonPath('data.total_quantity', 1)
        ->assertJsonPath('data.items.0.product.id', $keep->id)
        ->assertJsonPath('data.subtotal_cents', 12000)
        ->assertJsonPath('data.shipping_total_cents', 0)
        ->assertJsonPath('data.total_cents', 12000);

    expect(CartItem::query()->find($dropItem->id))->toBeNull();

    // Removing the last line leaves an empty cart, never 404.
    $lastItem = CartItem::query()->firstOrFail();

    $this->loginAs($user)->fromSpa()->deleteJson("/api/v1/cart/items/{$lastItem->id}")
        ->assertOk()
        ->assertJsonPath('data.items', [])
        ->assertJsonPath('data.line_count', 0)
        ->assertJsonPath('data.total_cents', 0);
});
