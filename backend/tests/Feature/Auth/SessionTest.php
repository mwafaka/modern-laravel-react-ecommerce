<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('returns the authenticated user from me', function (): void {
    $user = User::factory()->create([
        'name' => 'Maya Collins',
        'email' => 'maya@example.com',
    ]);

    $this->actingAs($user, 'web')->fromSpa()->getJson('/api/v1/auth/me')
        ->assertOk()
        ->assertJsonPath('data.id', $user->id)
        ->assertJsonPath('data.name', 'Maya Collins')
        ->assertJsonPath('data.email', 'maya@example.com')
        ->assertJsonPath('data.role', 'customer')
        ->assertJsonPath('data.is_active', true);
});

it('rejects guests from me with unauthenticated', function (): void {
    $this->fromSpa()->getJson('/api/v1/auth/me')
        ->assertUnauthorized()
        ->assertJsonPath('code', 'unauthenticated')
        ->assertJsonPath('message', 'Unauthenticated.');
});

it('logs out and invalidates the session', function (): void {
    $user = User::factory()->create();

    $this->actingAs($user, 'web')->fromSpa()->postJson('/api/v1/auth/logout')
        ->assertNoContent();

    $this->assertGuest('web');

    // Simulate a fresh request lifecycle: in production each request boots new
    // guard instances, while the test process would otherwise reuse the
    // Sanctum guard that resolved the user during the logout request.
    $this->app['auth']->forgetGuards();

    $this->fromSpa()->getJson('/api/v1/auth/me')
        ->assertUnauthorized()
        ->assertJsonPath('code', 'unauthenticated');
});

it('rejects guests from logout', function (): void {
    $this->fromSpa()->postJson('/api/v1/auth/logout')
        ->assertUnauthorized()
        ->assertJsonPath('code', 'unauthenticated');
});

it('lets a deactivated user sign out and invalidates the session', function (): void {
    $user = User::factory()->inactive()->create();

    $this->actingAs($user, 'web')->fromSpa()->postJson('/api/v1/auth/logout')
        ->assertNoContent();

    $this->assertGuest('web');

    $this->app['auth']->forgetGuards();

    $this->fromSpa()->getJson('/api/v1/auth/me')
        ->assertUnauthorized()
        ->assertJsonPath('code', 'unauthenticated');
});
