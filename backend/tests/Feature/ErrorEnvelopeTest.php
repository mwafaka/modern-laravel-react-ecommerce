<?php

declare(strict_types=1);

use Illuminate\Contracts\Debug\ExceptionHandler;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Support\Facades\Route;

uses(RefreshDatabase::class);

it('renders unknown api routes as a not_found envelope', function (): void {
    $this->getJson('/api/v1/does-not-exist')
        ->assertNotFound()
        ->assertJsonPath('code', 'not_found')
        ->assertJsonPath('message', 'The requested resource was not found.')
        ->assertJsonMissingPath('data')
        ->assertJsonMissingPath('errors');
});

it('renders an unauthenticated envelope for protected api routes even without an accept header', function (): void {
    $this->get('/api/v1/auth/me', ['Accept' => '*/*'])
        ->assertUnauthorized()
        ->assertJsonPath('code', 'unauthenticated')
        ->assertJsonPath('message', 'Unauthenticated.')
        ->assertJsonMissingPath('data');
});

it('renders unsupported methods as a method_not_allowed envelope', function (): void {
    $this->deleteJson('/api/v1/auth/login')
        ->assertMethodNotAllowed()
        ->assertJsonPath('code', 'method_not_allowed')
        ->assertJsonPath('message', 'The HTTP method is not supported for this route.');
});

it('renders unexpected exceptions as a generic server_error envelope', function (): void {
    Route::middleware('api')->get('/api/v1/_boom', static function (): never {
        throw new RuntimeException('Sensitive database details');
    });

    $response = $this->getJson('/api/v1/_boom');

    $response->assertInternalServerError()
        ->assertJsonPath('code', 'server_error')
        ->assertJsonPath('message', 'Something went wrong. Please try again later.')
        ->assertJsonMissingPath('trace');

    expect((string) $response->getContent())->not->toContain('Sensitive database details');
});

it('maps csrf token mismatches to a 419 envelope', function (): void {
    $request = Request::create('/api/v1/auth/login', 'POST', server: ['HTTP_ACCEPT' => 'application/json']);

    $response = app(ExceptionHandler::class)->render($request, new TokenMismatchException);

    expect($response->getStatusCode())->toBe(419);
    expect($response->getContent())->toBe(json_encode([
        'message' => 'Your session has expired. Please refresh the page and try again.',
        'code' => 'csrf_token_mismatch',
    ]));
});
