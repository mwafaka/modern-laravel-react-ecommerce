<?php

declare(strict_types=1);

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;

uses(RefreshDatabase::class);

it('registers a customer, signs them in, and returns the user resource', function (): void {
    $response = $this->fromSpa()->postJson('/api/v1/auth/register', [
        'name' => '  Maya Collins  ',
        'email' => '  Maya@Example.COM ',
        'password' => 'secret-pass-1',
        'password_confirmation' => 'secret-pass-1',
    ]);

    $response->assertCreated()
        ->assertJsonPath('data.name', 'Maya Collins')
        ->assertJsonPath('data.email', 'maya@example.com')
        ->assertJsonPath('data.role', 'customer')
        ->assertJsonPath('data.is_active', true)
        ->assertJsonStructure(['data' => ['id', 'name', 'email', 'role', 'is_active', 'created_at']])
        ->assertJsonMissingPath('data.password')
        ->assertJsonMissingPath('data.remember_token');

    $user = User::query()->where('email', 'maya@example.com')->firstOrFail();

    expect($user->role)->toBe(UserRole::Customer);
    expect($user->is_active)->toBeTrue();
    expect(Hash::check('secret-pass-1', $user->password))->toBeTrue();

    $this->assertAuthenticatedAs($user, 'web');

    $this->fromSpa()->getJson('/api/v1/auth/me')
        ->assertOk()
        ->assertJsonPath('data.email', 'maya@example.com');
});

it('ignores privileged fields and always creates a customer', function (): void {
    $this->fromSpa()->postJson('/api/v1/auth/register', [
        'name' => 'Sneaky Admin',
        'email' => 'sneaky@example.com',
        'password' => 'secret-pass-1',
        'password_confirmation' => 'secret-pass-1',
        'role' => 'admin',
        'is_active' => false,
    ])->assertCreated()
        ->assertJsonPath('data.role', 'customer')
        ->assertJsonPath('data.is_active', true);

    $user = User::query()->where('email', 'sneaky@example.com')->firstOrFail();

    expect($user->role)->toBe(UserRole::Customer);
    expect($user->is_active)->toBeTrue();
});

it('validates registration input with the standard error envelope', function (): void {
    $this->fromSpa()->postJson('/api/v1/auth/register', [])
        ->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonPath('message', 'The given data was invalid.')
        ->assertJsonValidationErrors(['name', 'email', 'password'])
        ->assertJsonMissingPath('data');
});

it('rejects duplicate emails and weak passwords', function (): void {
    User::factory()->create(['email' => 'taken@example.com']);

    $this->fromSpa()->postJson('/api/v1/auth/register', [
        'name' => 'Maya Collins',
        'email' => 'TAKEN@example.com',
        'password' => 'onlyletters',
        'password_confirmation' => 'onlyletters',
    ])->assertUnprocessable()
        ->assertJsonPath('code', 'validation_failed')
        ->assertJsonValidationErrors(['email', 'password']);

    $this->fromSpa()->postJson('/api/v1/auth/register', [
        'name' => 'Maya Collins',
        'email' => 'new@example.com',
        'password' => '12345678',
        'password_confirmation' => '12345678',
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['password']);

    $this->fromSpa()->postJson('/api/v1/auth/register', [
        'name' => 'Maya Collins',
        'email' => 'new@example.com',
        'password' => 'secret-pass-1',
        'password_confirmation' => 'different-pass-1',
    ])->assertUnprocessable()
        ->assertJsonValidationErrors(['password']);

    expect(User::query()->where('email', 'new@example.com')->exists())->toBeFalse();
});

it('rate limits registration to five requests per minute per IP', function (): void {
    for ($attempt = 0; $attempt < 5; $attempt++) {
        $this->fromSpa()->postJson('/api/v1/auth/register', [])->assertUnprocessable();
    }

    $this->fromSpa()->postJson('/api/v1/auth/register', [])
        ->assertTooManyRequests()
        ->assertJsonPath('code', 'too_many_requests')
        ->assertHeader('Retry-After');
});
