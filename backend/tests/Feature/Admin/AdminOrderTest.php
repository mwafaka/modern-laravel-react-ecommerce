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

it('lists all orders for admins with search, filters, sorting, and pagination', function (): void {
    $admin = User::factory()->admin()->create();
    $maya = User::factory()->create(['name' => 'Maya Collins', 'email' => 'maya@example.com']);
    $liam = User::factory()->create(['name' => 'Liam Chen', 'email' => 'liam@example.com']);
    $product = Product::factory()->create();

    $o1 = Order::factory()->create([
        'user_id' => $maya->id,
        'order_number' => 'VY-AAA0000001',
        'status' => OrderStatus::Pending,
        'payment_status' => PaymentStatus::Pending,
        'total_cents' => 5000,
        'placed_at' => Carbon::parse('2026-12-01 08:00:00', 'UTC'),
    ]);
    $o2 = Order::factory()->delivered()->create([
        'user_id' => $liam->id,
        'order_number' => 'VY-BBB0000002',
        'total_cents' => 20000,
        'placed_at' => Carbon::parse('2026-12-10 09:00:00', 'UTC'),
    ]);
    $o3 = Order::factory()->cancelled()->create([
        'user_id' => $maya->id,
        'order_number' => 'VY-CCC0000003',
        'total_cents' => 12000,
        'placed_at' => Carbon::parse('2026-12-15 10:00:00', 'UTC'),
    ]);
    $o4 = Order::factory()->processing()->create([
        'user_id' => $liam->id,
        'order_number' => 'VY-DDD0000004',
        'total_cents' => 12000,
        'placed_at' => Carbon::parse('2026-12-20 23:30:00', 'UTC'),
    ]);

    OrderItem::factory()->create([
        'order_id' => $o1->id,
        'product_id' => $product->id,
        'quantity' => 2,
        'unit_price_cents' => 2500,
        'line_total_cents' => 5000,
    ]);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders')
        ->assertOk()
        ->assertJsonPath('meta.total', 4)
        ->assertJsonPath('meta.per_page', 20)
        ->assertJsonPath('data.0.id', $o4->id)
        ->assertJsonPath('data.1.id', $o3->id)
        ->assertJsonPath('data.2.id', $o2->id)
        ->assertJsonPath('data.3.id', $o1->id)
        ->assertJsonPath('data.3.total_quantity', 2)
        ->assertJsonPath('data.3.customer.id', $maya->id)
        ->assertJsonPath('data.3.customer.name', 'Maya Collins')
        ->assertJsonPath('data.3.customer.email', 'maya@example.com')
        ->assertJsonMissingPath('data.0.status_history')
        ->assertJsonMissingPath('data.0.items')
        ->assertJsonMissingPath('data.0.shipping')
        ->assertJsonStructure([
            'data' => [[
                'id', 'order_number', 'status', 'payment_status', 'payment_method',
                'customer' => ['id', 'name', 'email'], 'subtotal_cents', 'shipping_total_cents',
                'total_cents', 'currency', 'total_quantity', 'placed_at',
            ]],
        ]);

    // Search matches order number, customer name, or customer email.
    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?search=ccc0000003')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $o3->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?search=maya')
        ->assertOk()
        ->assertJsonPath('meta.total', 2)
        ->assertJsonPath('data.0.id', $o3->id)
        ->assertJsonPath('data.1.id', $o1->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?search=liam@example.com')
        ->assertOk()
        ->assertJsonPath('meta.total', 2)
        ->assertJsonPath('data.0.id', $o4->id)
        ->assertJsonPath('data.1.id', $o2->id);

    // Status and payment filters.
    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?status=cancelled')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $o3->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?status=processing')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $o4->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?payment_status=paid')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $o2->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?payment_status=pending')
        ->assertOk()
        ->assertJsonPath('meta.total', 3);

    // Date range is inclusive on both ends using placed_at UTC dates.
    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?from=2026-12-10&to=2026-12-15')
        ->assertOk()
        ->assertJsonPath('meta.total', 2)
        ->assertJsonPath('data.0.id', $o3->id)
        ->assertJsonPath('data.1.id', $o2->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?from=2026-12-15')
        ->assertOk()
        ->assertJsonPath('meta.total', 2);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?to=2026-12-10')
        ->assertOk()
        ->assertJsonPath('meta.total', 2);

    // Sorting whitelist.
    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?sort=oldest')
        ->assertOk()
        ->assertJsonPath('data.0.id', $o1->id)
        ->assertJsonPath('data.3.id', $o4->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?sort=total_desc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $o2->id)
        ->assertJsonPath('data.1.id', $o4->id)
        ->assertJsonPath('data.2.id', $o3->id)
        ->assertJsonPath('data.3.id', $o1->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?sort=total_asc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $o1->id)
        ->assertJsonPath('data.1.id', $o3->id)
        ->assertJsonPath('data.2.id', $o4->id)
        ->assertJsonPath('data.3.id', $o2->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?per_page=2&page=2')
        ->assertOk()
        ->assertJsonPath('meta.per_page', 2)
        ->assertJsonPath('meta.current_page', 2)
        ->assertJsonPath('data.0.id', $o2->id)
        ->assertJsonPath('data.1.id', $o1->id);
});

it('validates admin order list query parameters', function (string $query, string $field): void {
    $admin = User::factory()->admin()->create();

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders?'.$query)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonValidationErrors([$field]);
})->with([
    'unknown status' => ['status=refunded', 'status'],
    'unknown payment status' => ['payment_status=refunded', 'payment_status'],
    'bad from format' => ['from=12/01/2026', 'from'],
    'bad to format' => ['to=2026-12-32', 'to'],
    'to before from' => ['from=2026-12-20&to=2026-12-10', 'to'],
    'unknown sort' => ['sort=popular', 'sort'],
    'per_page above max' => ['per_page=101', 'per_page'],
    'per_page below min' => ['per_page=0', 'per_page'],
    'page below min' => ['page=0', 'page'],
    'search too long' => ['search='.str_repeat('a', 101), 'search'],
]);

it('shows full order detail to admins and 404 for missing orders', function (): void {
    $admin = User::factory()->admin()->create(['name' => 'Veyra Admin']);
    $customer = User::factory()->create(['name' => 'Maya Collins']);
    $order = Order::factory()->create([
        'user_id' => $customer->id,
        'customer_note' => 'Leave at the door.',
    ]);

    OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_name' => 'Aria Desk Lamp',
        'product_sku' => 'VEY-LGT-001',
        'product_image' => 'products/lamp.webp',
        'quantity' => 2,
        'unit_price_cents' => 12900,
        'line_total_cents' => 25800,
    ]);

    OrderStatusHistory::factory()->create([
        'order_id' => $order->id,
        'changed_by_id' => $customer->id,
        'from_status' => null,
        'to_status' => OrderStatus::Pending,
        'note' => 'Order placed',
    ]);

    $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/orders/{$order->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $order->id)
        ->assertJsonPath('data.customer.id', $customer->id)
        ->assertJsonPath('data.shipping.name', $order->shipping_name)
        ->assertJsonPath('data.customer_note', 'Leave at the door.')
        ->assertJsonPath('data.total_quantity', 2)
        ->assertJsonPath('data.items.0.name', 'Aria Desk Lamp')
        ->assertJsonPath('data.items.0.image_url', '/storage/products/lamp.webp')
        ->assertJsonPath('data.status_history.0.note', 'Order placed');

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders/999999')
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');

    $this->loginAs($admin)->fromSpa()->patchJson('/api/v1/admin/orders/999999/status', ['status' => 'processing'])
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');
});

it('walks an order through processing, shipped, and delivered while marking payment paid', function (): void {
    $admin = User::factory()->admin()->create(['name' => 'Veyra Admin']);
    $customer = User::factory()->create();
    $product = Product::factory()->create(['stock_quantity' => 5]);

    $order = Order::factory()->pending()->create(['user_id' => $customer->id]);
    OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $product->id,
        'quantity' => 2,
        'unit_price_cents' => 2500,
        'line_total_cents' => 5000,
    ]);

    // Default note is recorded when none is supplied.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/orders/{$order->id}/status", [
        'status' => 'processing',
    ])
        ->assertOk()
        ->assertJsonPath('data.status', 'processing')
        ->assertJsonPath('data.payment_status', 'pending')
        ->assertJsonCount(1, 'data.status_history')
        ->assertJsonPath('data.status_history.0.from_status', 'pending')
        ->assertJsonPath('data.status_history.0.to_status', 'processing')
        ->assertJsonPath('data.status_history.0.note', 'Order accepted for fulfillment')
        ->assertJsonPath('data.status_history.0.changed_by.id', $admin->id)
        ->assertJsonPath('data.status_history.0.changed_by.name', 'Veyra Admin');

    // A custom note is trimmed and stored.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/orders/{$order->id}/status", [
        'status' => 'shipped',
        'note' => '  Handed to carrier, tracking VY123456789  ',
    ])
        ->assertOk()
        ->assertJsonPath('data.status', 'shipped')
        ->assertJsonPath('data.payment_status', 'pending')
        ->assertJsonCount(2, 'data.status_history')
        ->assertJsonPath('data.status_history.1.from_status', 'processing')
        ->assertJsonPath('data.status_history.1.to_status', 'shipped')
        ->assertJsonPath('data.status_history.1.note', 'Handed to carrier, tracking VY123456789');

    // A blank note falls back to the default and delivered collects payment.
    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/orders/{$order->id}/status", [
        'status' => 'delivered',
        'note' => '   ',
    ])
        ->assertOk()
        ->assertJsonPath('data.status', 'delivered')
        ->assertJsonPath('data.payment_status', 'paid')
        ->assertJsonCount(3, 'data.status_history')
        ->assertJsonPath('data.status_history.2.from_status', 'shipped')
        ->assertJsonPath('data.status_history.2.to_status', 'delivered')
        ->assertJsonPath('data.status_history.2.note', 'Order delivered and payment collected')
        ->assertJsonPath('data.status_history.2.changed_by.id', $admin->id);

    expect($order->fresh()?->status)->toBe(OrderStatus::Delivered);
    expect($order->fresh()?->payment_status)->toBe(PaymentStatus::Paid);
    expect($product->fresh()?->stock_quantity)->toBe(5);

    $stored = OrderStatusHistory::query()->where('order_id', $order->id)->orderBy('id')->get();
    expect($stored)->toHaveCount(3);
    expect($stored->pluck('note')->all())->toBe([
        'Order accepted for fulfillment',
        'Handed to carrier, tracking VY123456789',
        'Order delivered and payment collected',
    ]);
});

it('cancels an order as admin, restocks existing products, skips deleted ones, and keeps payment pending', function (): void {
    $admin = User::factory()->admin()->create();
    $customer = User::factory()->create();
    $lamp = Product::factory()->create(['name' => 'Aria Desk Lamp', 'stock_quantity' => 5]);
    $throw = Product::factory()->create(['name' => 'Linen Throw', 'stock_quantity' => 0]);
    $deleted = Product::factory()->create(['name' => 'Retired Vase', 'stock_quantity' => 3]);

    $order = Order::factory()->processing()->create(['user_id' => $customer->id]);
    OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $lamp->id,
        'product_name' => 'Aria Desk Lamp',
        'quantity' => 2,
    ]);
    OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $throw->id,
        'product_name' => 'Linen Throw',
        'quantity' => 1,
    ]);
    $deletedItem = OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $deleted->id,
        'product_name' => 'Retired Vase',
        'quantity' => 3,
    ]);

    $deleted->delete();

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/orders/{$order->id}/status", [
        'status' => 'cancelled',
    ])
        ->assertOk()
        ->assertJsonPath('data.status', 'cancelled')
        ->assertJsonPath('data.payment_status', 'pending')
        ->assertJsonCount(1, 'data.status_history')
        ->assertJsonPath('data.status_history.0.from_status', 'processing')
        ->assertJsonPath('data.status_history.0.to_status', 'cancelled')
        ->assertJsonPath('data.status_history.0.note', 'Order cancelled by administrator')
        ->assertJsonPath('data.items.2.product_id', null)
        ->assertJsonPath('data.items.2.name', 'Retired Vase');

    expect($lamp->fresh()?->stock_quantity)->toBe(7);
    expect($throw->fresh()?->stock_quantity)->toBe(1);
    expect($deleted->fresh())->toBeNull();
    expect($deletedItem->fresh()?->product_id)->toBeNull();
    expect($order->fresh()?->payment_status)->toBe(PaymentStatus::Pending);
});

it('allows admin cancellation of a pending order with a custom note', function (): void {
    $admin = User::factory()->admin()->create();
    $order = Order::factory()->pending()->create();

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/orders/{$order->id}/status", [
        'status' => 'cancelled',
        'note' => 'Customer requested cancellation by phone',
    ])
        ->assertOk()
        ->assertJsonPath('data.status', 'cancelled')
        ->assertJsonPath('data.status_history.0.note', 'Customer requested cancellation by phone');
});

it('rejects disallowed status transitions without side effects', function (string $current, string $target): void {
    $admin = User::factory()->admin()->create();
    $customer = User::factory()->create();
    $product = Product::factory()->create(['stock_quantity' => 9]);

    $order = Order::factory()->create([
        'user_id' => $customer->id,
        'status' => OrderStatus::from($current),
        'payment_status' => $current === 'delivered' ? PaymentStatus::Paid : PaymentStatus::Pending,
    ]);
    OrderItem::factory()->create([
        'order_id' => $order->id,
        'product_id' => $product->id,
        'quantity' => 2,
    ]);

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/orders/{$order->id}/status", [
        'status' => $target,
    ])
        ->assertStatus(409)
        ->assertJsonPath('code', 'invalid_order_transition')
        ->assertJsonPath('message', "Orders cannot transition from \"{$current}\" to \"{$target}\".")
        ->assertJsonMissingPath('data')
        ->assertJsonMissingPath('errors');

    expect($order->fresh()?->status)->toBe(OrderStatus::from($current));
    expect($order->fresh()?->payment_status->value)->toBe($current === 'delivered' ? 'paid' : 'pending');
    expect($product->fresh()?->stock_quantity)->toBe(9);
    expect(OrderStatusHistory::query()->where('order_id', $order->id)->count())->toBe(0);
})->with([
    'pending to shipped' => ['pending', 'shipped'],
    'pending to delivered' => ['pending', 'delivered'],
    'processing to delivered' => ['processing', 'delivered'],
    'processing to processing' => ['processing', 'processing'],
    'shipped to processing' => ['shipped', 'processing'],
    'shipped to shipped' => ['shipped', 'shipped'],
    'shipped to cancelled' => ['shipped', 'cancelled'],
    'delivered to processing' => ['delivered', 'processing'],
    'delivered to shipped' => ['delivered', 'shipped'],
    'delivered to delivered' => ['delivered', 'delivered'],
    'delivered to cancelled' => ['delivered', 'cancelled'],
    'cancelled to processing' => ['cancelled', 'processing'],
    'cancelled to shipped' => ['cancelled', 'shipped'],
    'cancelled to delivered' => ['cancelled', 'delivered'],
    'cancelled to cancelled' => ['cancelled', 'cancelled'],
]);

it('validates admin status update payloads', function (): void {
    $admin = User::factory()->admin()->create();
    $order = Order::factory()->pending()->create();

    $invalid = [
        'missing status' => [['note' => 'No status'], 'status'],
        'target pending not accepted' => [['status' => 'pending'], 'status'],
        'unknown target' => [['status' => 'refunded'], 'status'],
        'note too long' => [['status' => 'processing', 'note' => str_repeat('n', 501)], 'note'],
        'non-string note' => [['status' => 'processing', 'note' => ['bad']], 'note'],
    ];

    foreach ($invalid as [$payload, $field]) {
        $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/orders/{$order->id}/status", $payload)
            ->assertUnprocessable()
            ->assertJsonPath('code', 'validation_failed')
            ->assertJsonValidationErrors([$field]);
    }

    expect($order->fresh()?->status)->toBe(OrderStatus::Pending);
    expect(OrderStatusHistory::query()->where('order_id', $order->id)->count())->toBe(0);
});
