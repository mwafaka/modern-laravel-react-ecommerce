<?php

declare(strict_types=1);

use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Enums\UserRole;
use App\Models\CartItem;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('refuses to run in production', function (): void {
    $original = app()->environment();
    $this->app['env'] = 'production';

    try {
        expect(fn () => (new DatabaseSeeder)->run())
            ->toThrow(RuntimeException::class, 'disabled in production');
    } finally {
        $this->app['env'] = $original;
    }

    expect(User::query()->count())->toBe(0);
});

it('seeds a demo catalog, users, cart, and orders in local environments', function (): void {
    $this->seed(DatabaseSeeder::class);

    $admin = User::query()->where('email', 'admin@veyra.test')->firstOrFail();
    $customer = User::query()->where('email', 'customer@veyra.test')->firstOrFail();

    expect($admin->role)->toBe(UserRole::Admin);
    expect($customer->role)->toBe(UserRole::Customer);
    expect(Category::query()->count())->toBe(5);
    expect(Product::query()->count())->toBe(12);

    $orders = Order::query()->where('user_id', $customer->id)->get();
    expect($orders)->toHaveCount(5);
    expect($orders->map(fn (Order $order): string => $order->status->value)->sort()->values()->all())
        ->toBe(['cancelled', 'delivered', 'pending', 'processing', 'shipped']);

    $delivered = $orders->firstWhere('status', OrderStatus::Delivered);
    expect($delivered)->not->toBeNull();
    expect($delivered?->payment_status)->toBe(PaymentStatus::Paid);
    expect($delivered?->items()->count())->toBe(2);
    expect($delivered?->statusHistory()->count())->toBe(4);
    expect($delivered?->statusHistory()->first()?->from_status)->toBeNull();

    $cancelled = $orders->firstWhere('status', OrderStatus::Cancelled);
    expect($cancelled?->payment_status)->toBe(PaymentStatus::Pending);
    expect($cancelled?->statusHistory()->count())->toBe(2);

    expect(CartItem::query()->count())->toBe(2);
});

it('is idempotent when run more than once', function (): void {
    $this->seed(DatabaseSeeder::class);
    $this->seed(DatabaseSeeder::class);

    expect(User::query()->count())->toBe(2);
    expect(Category::query()->count())->toBe(5);
    expect(Product::query()->count())->toBe(12);
    expect(Order::query()->count())->toBe(5);
    expect(CartItem::query()->count())->toBe(2);
});
