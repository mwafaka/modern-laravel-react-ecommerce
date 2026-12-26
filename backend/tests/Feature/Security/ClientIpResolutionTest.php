<?php

declare(strict_types=1);

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

beforeEach(function (): void {
    // Test-only probe that echoes the IP Laravel resolved for the request.
    Route::middleware('api')->get('/api/v1/_ip-probe', static fn (Request $request): JsonResponse => response()->json([
        'data' => ['ip' => $request->ip()],
    ]));
});

it('resolves the right-most forwarded client address through the trusted gateway', function (): void {
    // In production the gateway is the only caller PHP-FPM sees, so "*" makes
    // Laravel trust that gateway hop and read the client address the TLS edge
    // placed in X-Forwarded-For.
    config(['trustedproxy.proxies' => '*']);

    $this->withServerVariables(['REMOTE_ADDR' => '172.18.0.10'])
        ->withHeaders(['X-Forwarded-For' => '203.0.113.7'])
        ->getJson('/api/v1/_ip-probe')
        ->assertOk()
        ->assertJsonPath('data.ip', '203.0.113.7');

    // A client-supplied entry to the left of the edge's value is ignored:
    // Laravel walks X-Forwarded-For from right to left and stops at the first
    // address that is not a trusted proxy.
    $this->withServerVariables(['REMOTE_ADDR' => '172.18.0.10'])
        ->withHeaders(['X-Forwarded-For' => '198.51.100.99, 203.0.113.8'])
        ->getJson('/api/v1/_ip-probe')
        ->assertOk()
        ->assertJsonPath('data.ip', '203.0.113.8');

    // Direct loopback requests (for example the production smoke test) have
    // no edge header and resolve to the connecting address.
    $this->withoutHeader('X-Forwarded-For')
        ->withServerVariables(['REMOTE_ADDR' => '172.18.0.10'])
        ->getJson('/api/v1/_ip-probe')
        ->assertOk()
        ->assertJsonPath('data.ip', '172.18.0.10');
});

it('ignores forwarded headers when no proxy is trusted', function (): void {
    config(['trustedproxy.proxies' => null]);

    $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.50'])
        ->withHeaders(['X-Forwarded-For' => '198.51.100.1'])
        ->getJson('/api/v1/_ip-probe')
        ->assertOk()
        ->assertJsonPath('data.ip', '203.0.113.50');
});

it('rate limits registration per forwarded client IP', function (): void {
    config(['trustedproxy.proxies' => '*']);

    $attempt = fn (string $clientIp) => $this->fromSpa()
        ->withServerVariables(['REMOTE_ADDR' => '172.18.0.10'])
        ->withHeaders(['X-Forwarded-For' => $clientIp])
        ->postJson('/api/v1/auth/register', []);

    // One abusive client exhausts its own registration budget...
    for ($i = 0; $i < 5; $i++) {
        $attempt('203.0.113.10')->assertUnprocessable();
    }

    $attempt('203.0.113.10')
        ->assertTooManyRequests()
        ->assertJsonPath('code', 'too_many_requests');

    // ...while a different visitor behind the same edge and gateway still has
    // its own bucket.
    $attempt('203.0.113.20')->assertUnprocessable();
});
