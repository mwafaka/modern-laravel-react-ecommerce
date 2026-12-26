<?php

declare(strict_types=1);

use App\Models\Cart;
use App\Models\CartItem;
use App\Models\Order;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    // Test-only probe route using the same middleware stack as /api/v1/admin/*.
    Route::middleware(['api', 'auth:sanctum', 'active', 'admin'])
        ->get('/api/v1/admin/_probe', static fn (): JsonResponse => response()->json(['data' => ['ok' => true]]));
});

it('blocks deactivated customers from authenticated endpoints until reactivated', function (): void {
    $user = User::factory()->inactive()->create();

    $this->actingAs($user, 'web')->fromSpa()->getJson('/api/v1/auth/me')
        ->assertForbidden()
        ->assertJsonPath('code', 'account_disabled');

    $user->is_active = true;
    $user->save();

    $this->actingAs($user, 'web')->fromSpa()->getJson('/api/v1/auth/me')
        ->assertOk()
        ->assertJsonPath('data.id', $user->id);
});

it('rejects guests from admin routes with 401', function (): void {
    $this->fromSpa()->getJson('/api/v1/admin/_probe')
        ->assertUnauthorized()
        ->assertJsonPath('code', 'unauthenticated');
});

it('rejects customers from admin routes with 403 forbidden', function (): void {
    $customer = User::factory()->create();

    $this->actingAs($customer, 'web')->fromSpa()->getJson('/api/v1/admin/_probe')
        ->assertForbidden()
        ->assertJsonPath('code', 'forbidden')
        ->assertJsonPath('message', 'This action is unauthorized.');
});

it('rejects deactivated admins from admin routes with account_disabled', function (): void {
    $admin = User::factory()->admin()->inactive()->create();

    $this->actingAs($admin, 'web')->fromSpa()->getJson('/api/v1/admin/_probe')
        ->assertForbidden()
        ->assertJsonPath('code', 'account_disabled');
});

it('allows active admins through the admin middleware', function (): void {
    $admin = User::factory()->admin()->create();

    $this->actingAs($admin, 'web')->fromSpa()->getJson('/api/v1/admin/_probe')
        ->assertOk()
        ->assertJsonPath('data.ok', true);
});

it('authorizes order viewing and cancellation through OrderPolicy', function (): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $admin = User::factory()->admin()->create();
    $order = Order::factory()->create(['user_id' => $owner->id]);

    expect(Gate::forUser($owner)->allows('view', $order))->toBeTrue();
    expect(Gate::forUser($owner)->allows('cancel', $order))->toBeTrue();
    expect(Gate::forUser($other)->allows('view', $order))->toBeFalse();
    expect(Gate::forUser($other)->allows('cancel', $order))->toBeFalse();
    expect(Gate::forUser($admin)->allows('view', $order))->toBeTrue();
    expect(Gate::forUser($admin)->allows('cancel', $order))->toBeFalse();
    expect(Gate::forUser($admin)->allows('updateStatus', $order))->toBeTrue();
    expect(Gate::forUser($owner)->allows('updateStatus', $order))->toBeFalse();
});

it('authorizes cart item mutations only for the cart owner', function (): void {
    $owner = User::factory()->create();
    $other = User::factory()->create();
    $cart = Cart::factory()->create(['user_id' => $owner->id]);
    $item = CartItem::factory()->create(['cart_id' => $cart->id]);

    expect(Gate::forUser($owner)->allows('update', $item))->toBeTrue();
    expect(Gate::forUser($owner)->allows('delete', $item))->toBeTrue();
    expect(Gate::forUser($other)->allows('update', $item))->toBeFalse();
    expect(Gate::forUser($other)->allows('delete', $item))->toBeFalse();
});

it('exposes the admin gate only to admins', function (): void {
    $admin = User::factory()->admin()->create();
    $customer = User::factory()->create();

    expect(Gate::forUser($admin)->allows('access-admin'))->toBeTrue();
    expect(Gate::forUser($customer)->allows('access-admin'))->toBeFalse();
});
