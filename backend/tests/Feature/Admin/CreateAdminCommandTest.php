<?php

declare(strict_types=1);

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\PendingCommand;

uses(RefreshDatabase::class);

it('creates an administrator account interactively', function (): void {
    $command = $this->artisan('app:create-admin');

    assert($command instanceof PendingCommand);

    $exitCode = $command
        ->expectsQuestion('Name', 'Veyra Admin')
        ->expectsQuestion('Email address', 'Admin@Veyra.test')
        ->expectsQuestion('Password', 'secret-pass-1')
        ->expectsQuestion('Confirm password', 'secret-pass-1')
        ->expectsOutputToContain('Administrator account created for admin@veyra.test.')
        ->run();

    expect($exitCode)->toBe(0);

    $user = User::query()->where('email', 'admin@veyra.test')->firstOrFail();

    expect($user->name)->toBe('Veyra Admin');
    expect($user->role)->toBe(UserRole::Admin);
    expect($user->is_active)->toBeTrue();
    expect(Hash::check('secret-pass-1', $user->password))->toBeTrue();
});

it('rejects invalid input and duplicate emails without creating an admin', function (): void {
    User::factory()->create(['email' => 'taken@example.com']);

    $command = $this->artisan('app:create-admin');

    assert($command instanceof PendingCommand);

    $exitCode = $command
        ->expectsQuestion('Name', '')
        ->expectsQuestion('Email address', 'taken@example.com')
        ->expectsQuestion('Password', 'short')
        ->expectsQuestion('Confirm password', 'different')
        ->expectsOutputToContain('The name field is required.')
        ->run();

    expect($exitCode)->toBe(1);
    expect(User::query()->where('role', UserRole::Admin)->exists())->toBeFalse();
});
