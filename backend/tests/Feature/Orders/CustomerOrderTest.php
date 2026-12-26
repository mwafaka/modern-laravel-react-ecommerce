<?php

declare(strict_types=1);

use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderStatusHistory;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;

uses(RefreshDatabase::class);

it('rejects guests from customer order endpoints', function (): void {
    $order = Order::factory()->create();

    $this->getJson('/api/v1/orders')->assertUnauthorized();
    $this->getJson("/api/v1/orders/{$order->id}")->assertUnauthorized();
    $this->postJson("/api/v1/orders/{$order->id}/cancel")->assertUnauthorized();
});

it('lists only the caller\'s orders newest first with pagination and summary shape', function (): void {
    $owner = User::factory()->create(['name' => 'Maya Collins', 'email' => 'maya@example.com']);
    $other = User::factory()->create();
    $product = Product::factory()->create();

    $oldest = Order::factory()->create([
        'user_id' => $owner->id,
        'placed_at' => Carbon::parse('2026-12-01 09:00:00', 'UTC'),
    ]);
    $tieFirst = Order::factory()->create([
        'user_id' => $owner->id,
        'placed_at' => Carbon::parse('2026-12-10 09:00:00', 'UTC'),
    ]);
    $tieSecond = Order::factory()->create([
        'user_id' => $owner->id,
        'placed_at' => Carbon::parse('2026-12-10 09:00:00', 'UTC'),
    ]);

    OrderItem::factory()->create([
        'order_id' => $tieSecond->id,
        'product_id' => $product->id,
        'quantity' => 2,
        'unit_price_cents' => 1500,
        'line_total_cents' => 3000,
    ]);
    OrderItem::factory()->create([
        'order_id' => $tieSecond->id,
        'product_id' => $product->id,
        'quantity' => 3,
        'unit_price_cents' => 1000,
        'line_total_cents' => 3000,
    ]);

    // Fill the list past the default page size.
    Order::factory()->count(8)->create([
        'user_id' => $owner->id,
        'placed_at' => Carbon::parse('2026-12-05 09:00:00', 'UTC'),
    ]);
    Order::factory()->count(2)->create([
        'user_id' => $other->id,
        'placed_at' => Carbon::parse('2026-12-05 09:00:00', 'UTC'),
    ]);

    $this->loginAs($owner)->fromSpa()->getJson('/api/v1/orders')
        ->assertOk()
        ->assertJsonPath('meta.total', 11)
        ->assertJsonPath('meta.per_page', 10)
        ->assertJsonCount(10, 'data')
        ->assertJsonStructure([
            'data' => [[
                'id', 'order_number', 'status', 'payment_status', 'payment_method',
                'customer' => ['id', 'name', 'email'], 'subtotal_cents', 'shipping_total_cents',
                'total_cents', 'currency', 'total_quantity', 'placed_at',
            ]],
        ])
        ->assertJsonMissingPath('data.0.status_history')
        ->assertJsonMissingPath('data.0.shipping')
        ->assertJsonMissingPath('data.0.items')
        ->assertJsonMissingPath('data.0.customer_note');

    foreach ($this->loginAs($owner)->fromSpa()->getJson('/api/v1/orders')->json('data') as $row) {
        expect($row['customer']['id'])->toBe($owner->id);
    }

    $this->loginAs($owner)->fromSpa()->getJson('/api/v1/orders?per_page=50')
        ->assertOk()
        ->assertJsonPath('meta.total', 11)
        ->assertJsonCount(11, 'data');

    // Newest first, id descending on tied placed_at, and the total quantity is summed.
    $this->loginAs($other)->fromSpa()->getJson('/api/v1/orders')
        ->assertOk()
        ->assertJsonPath('meta.total', 2);

    $detail = $this->loginAs($owner)->fromSpa()->getJson("/api/v1/orders/{$tieSecond->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $tieSecond->id)
        ->assertJsonPath('data.total_quantity', 5)
        ->assertJsonPath('data.customer.name', 'Maya Collins')
        ->assertJsonPath('data.customer.email', 'maya@example.com');

    $this->loginAs($owner)->fromSpa()->getJson('/api/v1/orders?per_page=50')
        ->assertOk()
        ->assertJsonPath('data.0.id', $tieSecond->id)
        ->assertJsonPath('data.1.id', $tieFirst->id);

    expect($detail->json('data.placed_at'))->toBe('2026-12-10T09:00:00.000000Z');
});

it('validates customer order list pagination', function (string $query, string $field): void {
    $user = User::factory()->create();

    $this->loginAs($user)->fromSpa()->getJson('/api/v1/orders?'.$query)
        ->assertUnprocessable()
        ->assertJsonValidationErrors([$field]);
})->with([
    'per_page above max' => ['per_page=51', 'per_page'],
    'per_page below min' => ['per_page=0', 'per_page'],
    'page below min' => ['page=0', 'page'],
    'page not integer' => ['page=abc', 'page'],
]);

it('returns full order detail to the owner with items and ordered status history', function (): void {
    $owner = User::factory()->create(['name' => 'Maya Collins']);
    $admin = User::factory()->admin()->create(['name' => 'Veyra Admin']);
    $product = Product::factory()->create(['name' => 'Aria Desk Lamp', 'sku' => 'VEY-LGT-001']);

    $order = Order::factory()->create([
        'user_id' => $owner->id,
        'customer_note' => 'Leave at the door.',
        'subtotal_cents' => 25800,
        'shipping_total_cents' => 0,
        'total_cents' => 25800,
    ]);

    OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $product->id,
        'product_name' => 'Aria Desk Lamp',
        'product_sku' => 'VEY-LGT-001',
        'product_image' => 'products/lamp.webp',
        'unit_price_cents' => 12900,
        'quantity' => 2,
        'line_total_cents' => 25800,
    ]);

    OrderStatusHistory::factory()->create([
        'order_id' => $order->id,
        'changed_by_id' => $owner->id,
        'from_status' => null,
        'to_status' => OrderStatus::Pending,
        'note' => 'Order placed',
        'created_at' => Carbon::parse('2026-12-23 10:15:30', 'UTC'),
    ]);
    OrderStatusHistory::factory()->create([
        'order_id' => $order->id,
        'changed_by_id' => $admin->id,
        'from_status' => OrderStatus::Pending,
        'to_status' => OrderStatus::Processing,
        'note' => 'Order accepted for fulfillment',
        'created_at' => Carbon::parse('2026-12-23 11:02:00', 'UTC'),
    ]);

    $this->loginAs($owner)->fromSpa()->getJson("/api/v1/orders/{$order->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $order->id)
        ->assertJsonPath('data.customer_note', 'Leave at the door.')
        ->assertJsonPath('data.shipping.name', $order->shipping_name)
        ->assertJsonPath('data.items.0.product_id', $product->id)
        ->assertJsonPath('data.items.0.image_url', '/storage/products/lamp.webp')
        ->assertJsonPath('data.items.0.unit_price_cents', 12900)
        ->assertJsonPath('data.items.0.quantity', 2)
        ->assertJsonPath('data.items.0.line_total_cents', 25800)
        ->assertJsonCount(2, 'data.status_history')
        ->assertJsonPath('data.status_history.0.from_status', null)
        ->assertJsonPath('data.status_history.0.to_status', 'pending')
        ->assertJsonPath('data.status_history.0.changed_by.name', 'Maya Collins')
        ->assertJsonPath('data.status_history.1.from_status', 'pending')
        ->assertJsonPath('data.status_history.1.to_status', 'processing')
        ->assertJsonPath('data.status_history.1.changed_by.name', 'Veyra Admin')
        ->assertJsonPath('data.status_history.1.created_at', '2026-12-23T11:02:00.000000Z');
});

it('forbids viewing another customer\'s order and returns 404 for missing orders', function (): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $order = Order::factory()->create(['user_id' => $owner->id]);

    $this->loginAs($other)->fromSpa()->getJson("/api/v1/orders/{$order->id}")
        ->assertForbidden()
        ->assertJsonPath('code', 'forbidden')
        ->assertJsonMissingPath('data');

    $this->loginAs($owner)->fromSpa()->getJson('/api/v1/orders/999999')
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');
});

it('lets the owner cancel a pending order, restocking existing products and keeping payment pending', function (): void {
    $owner = User::factory()->create(['name' => 'Maya Collins']);
    $lamp = Product::factory()->create(['name' => 'Aria Desk Lamp', 'stock_quantity' => 5]);
    $throw = Product::factory()->create(['name' => 'Linen Throw', 'stock_quantity' => 0]);

    $order = Order::factory()->pending()->create([
        'user_id' => $owner->id,
        'subtotal_cents' => 27800,
        'shipping_total_cents' => 0,
        'total_cents' => 27800,
    ]);

    $lampItem = OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $lamp->id,
        'product_name' => 'Aria Desk Lamp',
        'quantity' => 2,
        'unit_price_cents' => 12900,
        'line_total_cents' => 25800,
    ]);
    OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $throw->id,
        'product_name' => 'Linen Throw',
        'quantity' => 1,
        'unit_price_cents' => 2000,
        'line_total_cents' => 2000,
    ]);

    $this->loginAs($owner)->fromSpa()->postJson(
        "/api/v1/orders/{$order->id}/cancel",
        ['note' => 'Ordered the wrong size'],
    )
        ->assertOk()
        ->assertJsonPath('data.id', $order->id)
        ->assertJsonPath('data.status', 'cancelled')
        ->assertJsonPath('data.payment_status', 'pending')
        ->assertJsonPath('data.total_cents', 27800)
        ->assertJsonCount(2, 'data.items')
        ->assertJsonCount(1, 'data.status_history')
        ->assertJsonPath('data.status_history.0.from_status', 'pending')
        ->assertJsonPath('data.status_history.0.to_status', 'cancelled')
        ->assertJsonPath('data.status_history.0.note', 'Ordered the wrong size')
        ->assertJsonPath('data.status_history.0.changed_by.id', $owner->id);

    expect($lamp->fresh()?->stock_quantity)->toBe(7);
    expect($throw->fresh()?->stock_quantity)->toBe(1);
    expect($order->fresh()?->status)->toBe(OrderStatus::Cancelled);
    expect($order->fresh()?->payment_status)->toBe(PaymentStatus::Pending);
    expect($lampItem->fresh()?->product_id)->toBe($lamp->id);
    expect($order->items()->count())->toBe(2);
});

it('skips deleted products when restocking and uses a default note', function (): void {
    $owner = User::factory()->create();
    $kept = Product::factory()->create(['stock_quantity' => 3]);
    $deleted = Product::factory()->create(['stock_quantity' => 3]);

    $order = Order::factory()->pending()->create(['user_id' => $owner->id]);
    OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $kept->id,
        'quantity' => 4,
    ]);
    $deletedItem = OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $deleted->id,
        'product_name' => 'Deleted Product',
        'quantity' => 2,
    ]);

    $deleted->delete();

    expect($deletedItem->fresh()?->product_id)->toBeNull();

    $this->loginAs($owner)->fromSpa()->postJson("/api/v1/orders/{$order->id}/cancel")
        ->assertOk()
        ->assertJsonPath('data.status', 'cancelled')
        ->assertJsonPath('data.status_history.0.note', 'Cancelled by customer')
        ->assertJsonPath('data.items.0.product_id', $kept->id)
        ->assertJsonPath('data.items.1.product_id', null)
        ->assertJsonPath('data.items.1.name', 'Deleted Product');

    expect($kept->fresh()?->stock_quantity)->toBe(7);
    expect($deleted->fresh())->toBeNull();
});

it('rejects cancelling orders that are not pending', function (string $state): void {
    $owner = User::factory()->create();
    $product = Product::factory()->create(['stock_quantity' => 5]);
    $order = Order::factory()->create([
        'user_id' => $owner->id,
        'status' => OrderStatus::from($state),
        'payment_status' => $state === 'delivered' ? PaymentStatus::Paid : PaymentStatus::Pending,
    ]);

    OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $product->id,
        'quantity' => 2,
    ]);

    $current = $order->fresh()?->status;

    $this->loginAs($owner)->fromSpa()->postJson("/api/v1/orders/{$order->id}/cancel")
        ->assertStatus(409)
        ->assertJsonPath('code', 'invalid_order_transition')
        ->assertJsonPath('message', "Orders cannot transition from \"{$current?->value}\" to \"cancelled\".")
        ->assertJsonMissingPath('data');

    expect($order->fresh()?->status)->toBe($current);
    expect($product->fresh()?->stock_quantity)->toBe(5);
    expect(OrderStatusHistory::query()->where('order_id', $order->id)->count())->toBe(0);
})->with([
    'processing' => 'processing',
    'shipped' => 'shipped',
    'delivered' => 'delivered',
    'cancelled' => 'cancelled',
]);

it('forbids cancelling another customer\'s pending order', function (): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $product = Product::factory()->create(['stock_quantity' => 5]);
    $order = Order::factory()->pending()->create(['user_id' => $owner->id]);
    OrderItem::factory()->create(['order_id' => $order->id, 'product_id' => $product->id, 'quantity' => 2]);

    $this->loginAs($other)->fromSpa()->postJson("/api/v1/orders/{$order->id}/cancel")
        ->assertForbidden()
        ->assertJsonPath('code', 'forbidden');

    expect($order->fresh()?->status)->toBe(OrderStatus::Pending);
    expect($product->fresh()?->stock_quantity)->toBe(5);
    expect(OrderStatusHistory::query()->where('order_id', $order->id)->count())->toBe(0);
});

it('validates the optional cancellation note', function (): void {
    $owner = User::factory()->create();
    $order = Order::factory()->pending()->create(['user_id' => $owner->id]);

    $this->loginAs($owner)->fromSpa()->postJson(
        "/api/v1/orders/{$order->id}/cancel",
        ['note' => str_repeat('n', 501)],
    )
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['note']);

    $this->loginAs($owner)->fromSpa()->postJson(
        "/api/v1/orders/{$order->id}/cancel",
        ['note' => ['not', 'a', 'string']],
    )
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['note']);

    expect($order->fresh()?->status)->toBe(OrderStatus::Pending);
});
