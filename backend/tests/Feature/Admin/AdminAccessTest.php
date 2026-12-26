<?php

declare(strict_types=1);

use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('rejects guests from admin endpoints with 401', function (string $uri): void {
    $this->fromSpa()->getJson($uri)
        ->assertUnauthorized()
        ->assertJsonPath('code', 'unauthenticated');
})->with([
    '/api/v1/admin/dashboard',
    '/api/v1/admin/categories',
    '/api/v1/admin/products',
    '/api/v1/admin/orders',
    '/api/v1/admin/customers',
]);

it('rejects customers from every admin resource family with 403 forbidden', function (): void {
    $customer = User::factory()->create();
    $product = Product::factory()->create();

    $requests = [
        ['getJson', '/api/v1/admin/dashboard'],
        ['getJson', '/api/v1/admin/categories'],
        ['postJson', '/api/v1/admin/categories'],
        ['getJson', '/api/v1/admin/products'],
        ['postJson', '/api/v1/admin/products'],
        ['patchJson', "/api/v1/admin/products/{$product->id}"],
        ['deleteJson', "/api/v1/admin/products/{$product->id}"],
        ['getJson', '/api/v1/admin/orders'],
        ['getJson', '/api/v1/admin/customers'],
    ];

    foreach ($requests as [$method, $uri]) {
        $this->loginAs($customer)->fromSpa()->{$method}($uri)
            ->assertForbidden()
            ->assertJsonPath('code', 'forbidden')
            ->assertJsonPath('message', 'This action is unauthorized.')
            ->assertJsonMissingPath('data');
    }
});

it('rejects deactivated admins with account_disabled', function (): void {
    $admin = User::factory()->admin()->inactive()->create();

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/dashboard')
        ->assertForbidden()
        ->assertJsonPath('code', 'account_disabled');
});

it('allows active admins into the admin area', function (): void {
    $admin = User::factory()->admin()->create();

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/categories')
        ->assertOk();

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/products')
        ->assertOk();

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/orders')
        ->assertOk();

    $this->loginAs($admin)->fromSpa()->getJson('/api/v1/admin/customers')
        ->assertOk();
});
