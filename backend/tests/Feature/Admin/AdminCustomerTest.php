<?php

declare(strict_types=1);

use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

it('lists only customers with non-cancelled order statistics, search, status, sort, and pagination', function (): void {
    $admin = User::factory()->admin()->create(['name' => 'Veyra Admin']);

    $maya = User::factory()->create(['name' => 'Maya Collins', 'email' => 'maya@example.com']);
    $liam = User::factory()->create(['name' => 'Liam Chen', 'email' => 'liam@example.com']);
    $noor = User::factory()->inactive()->create(['name' => 'Noor Haddad', 'email' => 'noor@example.com']);

    DB::table('users')->where('id', $noor->id)->update(['created_at' => '2026-12-01 09:00:00']);
    DB::table('users')->where('id', $maya->id)->update(['created_at' => '2026-12-02 09:00:00']);
    DB::table('users')->where('id', $liam->id)->update(['created_at' => '2026-12-03 09:00:00']);

    Order::factory()->delivered()->create([
        'user_id' => $maya->id,
        'total_cents' => 10000,
        'placed_at' => Carbon::parse('2026-12-01 10:00:00', 'UTC'),
    ]);
    Order::factory()->pending()->create([
        'user_id' => $maya->id,
        'total_cents' => 5000,
        'placed_at' => Carbon::parse('2026-12-10 10:00:00', 'UTC'),
    ]);
    Order::factory()->cancelled()->create([
        'user_id' => $maya->id,
        'total_cents' => 99900,
        'placed_at' => Carbon::parse('2026-12-15 10:00:00', 'UTC'),
    ]);
    Order::factory()->pending()->create([
        'user_id' => $liam->id,
        'total_cents' => 2500,
        'placed_at' => Carbon::parse('2026-12-12 10:00:00', 'UTC'),
    ]);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers')
        ->assertOk()
        ->assertJsonPath('meta.total', 3)
        ->assertJsonPath('meta.per_page', 20)
        ->assertJsonCount(3, 'data')
        ->assertJsonStructure([
            'data' => [[
                'id', 'name', 'email', 'is_active', 'orders_count', 'total_spent_cents',
                'last_order_at', 'created_at',
            ]],
        ]);

    $default = $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers')->json('data');

    expect(array_column($default, 'id'))->toBe([$liam->id, $maya->id, $noor->id]);
    expect(array_column($default, 'id'))->not->toContain($admin->id);

    expect($default[0]['orders_count'])->toBe(1);
    expect($default[0]['total_spent_cents'])->toBe(2500);
    expect($default[0]['last_order_at'])->toBe('2026-12-12T10:00:00.000000Z');

    // Cancelled orders are excluded from both the count and the total.
    expect($default[1]['orders_count'])->toBe(2);
    expect($default[1]['total_spent_cents'])->toBe(15000);
    expect($default[1]['last_order_at'])->toBe('2026-12-10T10:00:00.000000Z');

    expect($default[2]['orders_count'])->toBe(0);
    expect($default[2]['total_spent_cents'])->toBe(0);
    expect($default[2]['last_order_at'])->toBeNull();
    expect($default[2]['is_active'])->toBe(false);

    // Search by name or email.
    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers?search=maya')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $maya->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers?search=liam@example.com')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $liam->id);

    // Status filters.
    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers?status=active')
        ->assertOk()
        ->assertJsonPath('meta.total', 2)
        ->assertJsonPath('data.0.id', $liam->id)
        ->assertJsonPath('data.1.id', $maya->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers?status=inactive')
        ->assertOk()
        ->assertJsonPath('meta.total', 1)
        ->assertJsonPath('data.0.id', $noor->id);

    // Sort whitelist.
    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers?sort=name_asc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $liam->id)
        ->assertJsonPath('data.1.id', $maya->id)
        ->assertJsonPath('data.2.id', $noor->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers?sort=name_desc')
        ->assertOk()
        ->assertJsonPath('data.0.id', $noor->id)
        ->assertJsonPath('data.1.id', $maya->id)
        ->assertJsonPath('data.2.id', $liam->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers?sort=newest')
        ->assertOk()
        ->assertJsonPath('data.0.id', $liam->id);

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers?per_page=2&page=2')
        ->assertOk()
        ->assertJsonPath('meta.per_page', 2)
        ->assertJsonPath('meta.current_page', 2)
        ->assertJsonPath('meta.total', 3)
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $noor->id);
});

it('validates admin customer list query parameters', function (string $query, string $field): void {
    $admin = User::factory()->admin()->create();

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers?'.$query)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonValidationErrors([$field]);
})->with([
    'unknown status' => ['status=disabled', 'status'],
    'unknown sort' => ['sort=orders', 'sort'],
    'per_page above max' => ['per_page=101', 'per_page'],
    'per_page below min' => ['per_page=0', 'per_page'],
    'page below min' => ['page=0', 'page'],
    'search too long' => ['search='.str_repeat('a', 101), 'search'],
]);

it('shows customer detail with statistics and the five most recent orders', function (): void {
    $admin = User::factory()->admin()->create();
    $customer = User::factory()->create(['name' => 'Maya Collins', 'email' => 'maya@example.com']);
    $product = Product::factory()->create();

    $orders = [];

    for ($index = 0; $index < 6; $index++) {
        $orders[] = Order::factory()->create([
            'user_id' => $customer->id,
            'status' => $index === 5 ? OrderStatus::Cancelled : OrderStatus::Pending,
            'payment_status' => PaymentStatus::Pending,
            'total_cents' => ($index + 1) * 1000,
            'placed_at' => Carbon::parse('2026-12-'.str_pad((string) ($index + 1), 2, '0', STR_PAD_LEFT).' 09:00:00', 'UTC'),
        ]);
    }

    OrderItem::factory()->create([
        'order_id' => $orders[5]->id,
        'product_id' => $product->id,
        'quantity' => 2,
        'unit_price_cents' => 1500,
        'line_total_cents' => 3000,
    ]);

    $response = $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/customers/{$customer->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $customer->id)
        ->assertJsonPath('data.name', 'Maya Collins')
        ->assertJsonPath('data.email', 'maya@example.com')
        ->assertJsonPath('data.orders_count', 5)
        ->assertJsonPath('data.total_spent_cents', 15000)
        ->assertJsonPath('data.last_order_at', '2026-12-05T09:00:00.000000Z')
        ->assertJsonCount(5, 'data.recent_orders')
        ->assertJsonPath('data.recent_orders.0.id', $orders[5]->id)
        ->assertJsonPath('data.recent_orders.0.status', 'cancelled')
        ->assertJsonPath('data.recent_orders.0.total_quantity', 2)
        ->assertJsonPath('data.recent_orders.0.customer.id', $customer->id)
        ->assertJsonPath('data.recent_orders.4.id', $orders[1]->id)
        ->assertJsonMissingPath('data.recent_orders.5')
        ->assertJsonMissingPath('data.recent_orders.0.status_history');

    expect($response->json('data.recent_orders.0.placed_at'))->toBe('2026-12-06T09:00:00.000000Z');
});

it('scopes the customer binding to customer accounts and returns 404 for admins and unknown ids', function (): void {
    $admin = User::factory()->admin()->create();
    $otherAdmin = User::factory()->admin()->create();
    $customer = User::factory()->create();

    $this->loginAs($admin)->fromSpa()->getJson("/api/v1/admin/customers/{$otherAdmin->id}")
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/customers/{$admin->id}", ['is_active' => false])
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/customers/{$otherAdmin->id}", ['is_active' => false])
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers/999999')
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');

    $this->loginAs($admin)->fromSpa()->patchJson('/api/v1/admin/customers/999999', ['is_active' => false])
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found');

    expect($admin->fresh()?->is_active)->toBeTrue();
    expect($otherAdmin->fresh()?->is_active)->toBeTrue();
    expect($customer->fresh()?->is_active)->toBeTrue();
});

it('deactivates and reactivates a customer, blocking and restoring authenticated access', function (): void {
    $admin = User::factory()->admin()->create();
    $customer = User::factory()->create(['name' => 'Maya Collins']);
    $order = Order::factory()->pending()->create([
        'user_id' => $customer->id,
        'placed_at' => Carbon::parse('2026-12-20 09:00:00', 'UTC'),
    ]);

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/customers/{$customer->id}", [
        'is_active' => false,
    ])
        ->assertOk()
        ->assertJsonPath('data.id', $customer->id)
        ->assertJsonPath('data.is_active', false)
        ->assertJsonPath('data.orders_count', 1)
        ->assertJsonCount(1, 'data.recent_orders')
        ->assertJsonPath('data.recent_orders.0.id', $order->id);

    expect($customer->fresh()?->is_active)->toBeFalse();

    // Deactivated customers are rejected on authenticated endpoints, but their data remains.
    $this->loginAs($customer->refresh())->fromSpa()->getJson('/api/v1/cart')
        ->assertForbidden()
        ->assertJsonPath('code', 'account_disabled');

    $this->loginAs($customer)->fromSpa()->getJson("/api/v1/orders/{$order->id}")
        ->assertForbidden()
        ->assertJsonPath('code', 'account_disabled');

    $this->loginAs($customer)->fromSpa()->postJson('/api/v1/auth/login', [
        'email' => $customer->email,
        'password' => 'password',
    ])
        ->assertForbidden()
        ->assertJsonPath('code', 'account_disabled');

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/customers/{$customer->id}", [
        'is_active' => true,
    ])
        ->assertOk()
        ->assertJsonPath('data.is_active', true)
        ->assertJsonPath('data.orders_count', 1);

    expect($customer->fresh()?->is_active)->toBeTrue();
    expect(Order::query()->where('user_id', $customer->id)->count())->toBe(1);

    $this->loginAs($customer->refresh())->fromSpa()->getJson('/api/v1/cart')
        ->assertOk();

    $this->loginAs($customer)->fromSpa()->getJson("/api/v1/orders/{$order->id}")
        ->assertOk();
});

it('validates the customer activation payload', function (array $payload, string $field): void {
    $admin = User::factory()->admin()->create();
    $customer = User::factory()->create();

    $this->loginAs($admin)->fromSpa()->patchJson("/api/v1/admin/customers/{$customer->id}", $payload)
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonValidationErrors([$field]);

    expect($customer->fresh()?->is_active)->toBeTrue();
})->with([
    'missing is_active' => [[], 'is_active'],
    'non-boolean is_active' => [['is_active' => 'maybe'], 'is_active'],
    'null is_active' => [['is_active' => null], 'is_active'],
]);
