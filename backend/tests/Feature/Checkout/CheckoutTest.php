<?php

declare(strict_types=1);

use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderStatusHistory;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('rejects guests from checkout', function (): void {
    $this->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload())
        ->assertUnauthorized()
        ->assertJsonPath('code', 'unauthenticated');
});

it('rejects deactivated accounts from checkout', function (): void {
    $user = User::factory()->inactive()->create();

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload())
        ->assertForbidden()
        ->assertJsonPath('code', 'account_disabled');
});

it('validates checkout shipping and payment fields', function (array $overrides, string $field): void {
    $user = User::factory()->create();

    $response = $this->loginAs($user)->fromSpa()->postJson(
        '/api/v1/checkout',
        $this->checkoutPayload($overrides),
    );

    $response->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonPath('message', 'The given data was invalid.')
        ->assertJsonValidationErrors([$field]);

    expect(Order::query()->count())->toBe(0);
})->with([
    'missing shipping name' => [['shipping_name' => ''], 'shipping_name'],
    'shipping name too long' => [['shipping_name' => str_repeat('a', 121)], 'shipping_name'],
    'phone with letters' => [['shipping_phone' => 'call-me'], 'shipping_phone'],
    'phone without digits' => [['shipping_phone' => '+++---'], 'shipping_phone'],
    'phone too long' => [['shipping_phone' => '+1'.str_repeat('5', 31)], 'shipping_phone'],
    'missing address line 1' => [['shipping_address_line1' => ''], 'shipping_address_line1'],
    'address line 2 too long' => [['shipping_address_line2' => str_repeat('b', 181)], 'shipping_address_line2'],
    'missing city' => [['shipping_city' => ''], 'shipping_city'],
    'missing state' => [['shipping_state' => ''], 'shipping_state'],
    'missing postal code' => [['shipping_postal_code' => ''], 'shipping_postal_code'],
    'lowercase country' => [['shipping_country' => 'us'], 'shipping_country'],
    'country too long' => [['shipping_country' => 'USA'], 'shipping_country'],
    'note too long' => [['customer_note' => str_repeat('n', 501)], 'customer_note'],
    'unsupported payment method' => [['payment_method' => 'card'], 'payment_method'],
    'missing payment method' => [['payment_method' => ''], 'payment_method'],
]);

it('requires every mandatory checkout field', function (): void {
    $user = User::factory()->create();

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/checkout', [])
        ->assertUnprocessable()
        ->assertJsonValidationErrors([
            'shipping_name',
            'shipping_phone',
            'shipping_address_line1',
            'shipping_city',
            'shipping_state',
            'shipping_postal_code',
            'shipping_country',
            'payment_method',
        ]);
});

it('places an order from the cart, snapshots items, decrements stock, and clears the cart', function (): void {
    $user = User::factory()->create(['name' => 'Maya Collins', 'email' => 'maya@example.com']);
    $other = User::factory()->create();

    $lamp = Product::factory()->create([
        'name' => 'Aria Desk Lamp',
        'sku' => 'VEY-LGT-001',
        'price_cents' => 12900,
        'stock_quantity' => 10,
    ]);
    ProductImage::factory()->create([
        'product_id' => $lamp->id,
        'path' => 'products/lamp.webp',
        'sort_order' => 0,
    ]);
    $mug = Product::factory()->create([
        'name' => 'Ceramic Mug',
        'sku' => 'VEY-HOM-002',
        'price_cents' => 2500,
        'stock_quantity' => 5,
    ]);

    $cart = Cart::factory()->create(['user_id' => $user->id]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $lamp->id, 'quantity' => 2]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $mug->id, 'quantity' => 1]);

    $response = $this->loginAs($user)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload([
        // Attempts to inject money values, statuses, ownership, or stock must be ignored.
        'subtotal_cents' => 1,
        'shipping_total_cents' => 999,
        'total_cents' => 1,
        'status' => 'delivered',
        'payment_status' => 'paid',
        'user_id' => $other->id,
        'placed_at' => '2020-01-01 00:00:00',
    ]));

    $response->assertCreated()
        ->assertJsonPath('data.status', 'pending')
        ->assertJsonPath('data.payment_status', 'pending')
        ->assertJsonPath('data.payment_method', 'cod')
        ->assertJsonPath('data.customer.id', $user->id)
        ->assertJsonPath('data.customer.name', 'Maya Collins')
        ->assertJsonPath('data.customer.email', 'maya@example.com')
        ->assertJsonPath('data.shipping.name', 'Maya Collins')
        ->assertJsonPath('data.shipping.phone', '+1 555 010 2040')
        ->assertJsonPath('data.shipping.address_line1', '48 Linden Street')
        ->assertJsonPath('data.shipping.address_line2', 'Apt 3B')
        ->assertJsonPath('data.shipping.city', 'Portland')
        ->assertJsonPath('data.shipping.state', 'OR')
        ->assertJsonPath('data.shipping.postal_code', '97205')
        ->assertJsonPath('data.shipping.country', 'US')
        ->assertJsonPath('data.customer_note', 'Leave with the front desk if I am out.')
        ->assertJsonPath('data.subtotal_cents', 28300)
        ->assertJsonPath('data.shipping_total_cents', 0)
        ->assertJsonPath('data.total_cents', 28300)
        ->assertJsonPath('data.currency', 'USD')
        ->assertJsonPath('data.total_quantity', 3)
        ->assertJsonCount(2, 'data.items')
        ->assertJsonPath('data.items.0.product_id', $lamp->id)
        ->assertJsonPath('data.items.0.name', 'Aria Desk Lamp')
        ->assertJsonPath('data.items.0.sku', 'VEY-LGT-001')
        ->assertJsonPath('data.items.0.image_url', '/storage/products/lamp.webp')
        ->assertJsonPath('data.items.0.unit_price_cents', 12900)
        ->assertJsonPath('data.items.0.quantity', 2)
        ->assertJsonPath('data.items.0.line_total_cents', 25800)
        ->assertJsonPath('data.items.1.product_id', $mug->id)
        ->assertJsonPath('data.items.1.name', 'Ceramic Mug')
        ->assertJsonPath('data.items.1.sku', 'VEY-HOM-002')
        ->assertJsonPath('data.items.1.image_url', null)
        ->assertJsonPath('data.items.1.unit_price_cents', 2500)
        ->assertJsonPath('data.items.1.quantity', 1)
        ->assertJsonPath('data.items.1.line_total_cents', 2500)
        ->assertJsonCount(1, 'data.status_history')
        ->assertJsonPath('data.status_history.0.from_status', null)
        ->assertJsonPath('data.status_history.0.to_status', 'pending')
        ->assertJsonPath('data.status_history.0.note', 'Order placed')
        ->assertJsonPath('data.status_history.0.changed_by.id', $user->id)
        ->assertJsonPath('data.status_history.0.changed_by.name', 'Maya Collins');

    expect($response->json('data.order_number'))->toStartWith('VY-');
    expect($response->json('data.placed_at'))->not->toBeNull();
    expect($response->json('data.created_at'))->not->toBeNull();
    expect($response->json('data.updated_at'))->not->toBeNull();

    $order = Order::query()->sole();

    expect($order->user_id)->toBe($user->id);
    expect($order->status)->toBe(OrderStatus::Pending);
    expect($order->payment_status)->toBe(PaymentStatus::Pending);
    expect($order->subtotal_cents)->toBe(28300);
    expect($order->shipping_total_cents)->toBe(0);
    expect($order->total_cents)->toBe(28300);
    expect(OrderItem::query()->where('order_id', $order->id)->count())->toBe(2);
    expect(OrderStatusHistory::query()->where('order_id', $order->id)->count())->toBe(1);

    expect($lamp->fresh()?->stock_quantity)->toBe(8);
    expect($mug->fresh()?->stock_quantity)->toBe(4);
    expect(CartItem::query()->where('cart_id', $cart->id)->count())->toBe(0);

    $this->loginAs($user)->fromSpa()->getJson('/api/v1/cart')
        ->assertOk()
        ->assertJsonPath('data.items', [])
        ->assertJsonPath('data.total_cents', 0);
});

it('charges flat shipping below the free-shipping threshold', function (): void {
    $user = User::factory()->create();
    $product = Product::factory()->create(['price_cents' => 2000, 'stock_quantity' => 3]);
    $cart = Cart::factory()->create(['user_id' => $user->id]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $product->id, 'quantity' => 1]);

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload())
        ->assertCreated()
        ->assertJsonPath('data.subtotal_cents', 2000)
        ->assertJsonPath('data.shipping_total_cents', 800)
        ->assertJsonPath('data.total_cents', 2800);

    $order = Order::query()->sole();
    expect($order->total_cents)->toBe(2800);
    expect($product->fresh()?->stock_quantity)->toBe(2);
});

it('returns cart_empty when the customer has no cart or an empty cart', function (): void {
    $user = User::factory()->create();

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload())
        ->assertStatus(409)
        ->assertJsonPath('code', 'cart_empty')
        ->assertJsonPath('message', 'Your cart is empty.')
        ->assertJsonMissingPath('data')
        ->assertJsonMissingPath('errors');

    $cart = Cart::factory()->create(['user_id' => $user->id]);

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload())
        ->assertStatus(409)
        ->assertJsonPath('code', 'cart_empty');

    expect(Order::query()->count())->toBe(0);
    expect($cart->items()->count())->toBe(0);
});

it('collects every stock or availability failure and rolls back the whole checkout', function (): void {
    $user = User::factory()->create();
    $cart = Cart::factory()->create(['user_id' => $user->id]);

    $ok = Product::factory()->create(['name' => 'Okay Mug', 'price_cents' => 1000, 'stock_quantity' => 5]);
    $short = Product::factory()->create(['name' => 'Linen Throw', 'price_cents' => 2000, 'stock_quantity' => 2]);
    $inactive = Product::factory()->create(['name' => 'Old Poster', 'price_cents' => 1000, 'stock_quantity' => 10]);
    $soldOut = Product::factory()->create(['name' => 'Glass Vase', 'price_cents' => 1000, 'stock_quantity' => 1]);

    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $ok->id, 'quantity' => 2]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $short->id, 'quantity' => 3]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $inactive->id, 'quantity' => 1]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $soldOut->id, 'quantity' => 2]);

    $inactive->is_active = false;
    $inactive->save();

    // Stock changed after the items were added to the cart.
    expect($short->fresh()?->stock_quantity)->toBe(2);
    expect($soldOut->fresh()?->stock_quantity)->toBe(1);

    $response = $this->loginAs($user)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload([
        'total_cents' => 1,
    ]));

    $response->assertStatus(409)
        ->assertJsonPath('code', 'insufficient_stock')
        ->assertJsonPath('message', 'One or more items are no longer available.')
        ->assertJsonMissingPath('data');

    expect($response->json('errors.items'))->toBe([
        'Only 2 units of "Linen Throw" are available.',
        '"Old Poster" is no longer available.',
        'Only 1 units of "Glass Vase" are available.',
    ]);

    // Nothing was persisted or mutated.
    expect(Order::query()->count())->toBe(0);
    expect(OrderItem::query()->count())->toBe(0);
    expect(OrderStatusHistory::query()->count())->toBe(0);
    expect($ok->fresh()?->stock_quantity)->toBe(5);
    expect($short->fresh()?->stock_quantity)->toBe(2);
    expect($inactive->fresh()?->stock_quantity)->toBe(10);
    expect($soldOut->fresh()?->stock_quantity)->toBe(1);
    expect(CartItem::query()->where('cart_id', $cart->id)->count())->toBe(4);
});

it('returns cart_empty if checkout is attempted twice after success', function (): void {
    $user = User::factory()->create();
    $product = Product::factory()->create(['price_cents' => 15000, 'stock_quantity' => 5]);
    $cart = Cart::factory()->create(['user_id' => $user->id]);
    CartItem::factory()->create(['cart_id' => $cart->id, 'product_id' => $product->id, 'quantity' => 2]);

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload())
        ->assertCreated();

    $this->loginAs($user)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload())
        ->assertStatus(409)
        ->assertJsonPath('code', 'cart_empty');

    expect(Order::query()->count())->toBe(1);
    expect($product->fresh()?->stock_quantity)->toBe(3);
});

it('rate limits checkout to ten attempts per minute per user', function (): void {
    $first = User::factory()->create();
    $second = User::factory()->create();

    for ($attempt = 0; $attempt < 10; $attempt++) {
        $this->loginAs($first)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload())
            ->assertStatus(409)
            ->assertJsonPath('code', 'cart_empty');
    }

    $this->loginAs($first)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload())
        ->assertTooManyRequests()
        ->assertJsonPath('code', 'too_many_requests')
        ->assertJsonPath('message', 'Too many requests. Please try again later.')
        ->assertHeader('Retry-After');

    // A different user from the same test IP has an independent budget.
    $this->loginAs($second)->fromSpa()->postJson('/api/v1/checkout', $this->checkoutPayload())
        ->assertStatus(409)
        ->assertJsonPath('code', 'cart_empty');
});
