<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

it('signs in with valid credentials and returns the user', function (): void {
    $user = User::factory()->create(['email' => 'maya@example.com']);

    $this->fromSpa()->postJson('/api/v1/auth/login', [
        'email' => 'MAYA@example.com',
        'password' => 'password',
    ])->assertOk()
        ->assertJsonPath('data.id', $user->id)
        ->assertJsonPath('data.email', 'maya@example.com')
        ->assertJsonPath('data.role', 'customer')
        ->assertJsonMissingPath('data.password');

    $this->assertAuthenticatedAs($user, 'web');
});

it('rejects wrong credentials with a validation error', function (): void {
    User::factory()->create(['email' => 'maya@example.com']);

    $this->fromSpa()->postJson('/api/v1/auth/login', [
        'email' => 'maya@example.com',
        'password' => 'wrong-password',
    ])->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonPath('errors.email.0', 'These credentials do not match our records.');

    $this->assertGuest('web');
});

it('rejects deactivated accounts with account_disabled', function (): void {
    User::factory()->inactive()->create(['email' => 'maya@example.com']);

    $this->fromSpa()->postJson('/api/v1/auth/login', [
        'email' => 'maya@example.com',
        'password' => 'password',
    ])->assertForbidden()
        ->assertJsonPath('code', 'account_disabled')
        ->assertJsonMissingPath('errors');

    $this->assertGuest('web');
});

it('rate limits failed logins after five attempts per email and IP', function (): void {
    User::factory()->create(['email' => 'maya@example.com']);

    for ($attempt = 0; $attempt < 5; $attempt++) {
        $this->fromSpa()->postJson('/api/v1/auth/login', [
            'email' => 'maya@example.com',
            'password' => 'wrong-password',
        ])->assertUnprocessable();
    }

    // Even the correct password is rejected while the limiter is active.
    $this->fromSpa()->postJson('/api/v1/auth/login', [
        'email' => 'MAYA@example.com',
        'password' => 'password',
    ])->assertTooManyRequests()
        ->assertJsonPath('code', 'too_many_requests')
        ->assertHeader('Retry-After');

    $this->assertGuest('web');
});

it('does not rate limit a different email from the same IP', function (): void {
    User::factory()->create(['email' => 'maya@example.com']);
    User::factory()->create(['email' => 'liam@example.com']);

    for ($attempt = 0; $attempt < 5; $attempt++) {
        $this->fromSpa()->postJson('/api/v1/auth/login', [
            'email' => 'maya@example.com',
            'password' => 'wrong-password',
        ])->assertUnprocessable();
    }

    $this->fromSpa()->postJson('/api/v1/auth/login', [
        'email' => 'liam@example.com',
        'password' => 'password',
    ])->assertOk();
});

it('clears failed attempts after a successful login', function (): void {
    User::factory()->create(['email' => 'maya@example.com']);

    for ($attempt = 0; $attempt < 4; $attempt++) {
        $this->fromSpa()->postJson('/api/v1/auth/login', [
            'email' => 'maya@example.com',
            'password' => 'wrong-password',
        ])->assertUnprocessable();
    }

    $this->fromSpa()->postJson('/api/v1/auth/login', [
        'email' => 'maya@example.com',
        'password' => 'password',
    ])->assertOk();

    // The counter was cleared, so a fresh failure is a validation error, not a 429.
    $this->fromSpa()->postJson('/api/v1/auth/login', [
        'email' => 'maya@example.com',
        'password' => 'wrong-password',
    ])->assertUnprocessable();
});
