<?php

declare(strict_types=1);

it('responds to the health check', function (): void {
    $this->get('/up')->assertOk();
});

it('issues a csrf cookie for the SPA', function (): void {
    $response = $this->get('/sanctum/csrf-cookie');

    $response->assertNoContent();
    $response->assertCookie('XSRF-TOKEN');
});

it('renders missing api routes as json', function (): void {
    $this->get('/api/v1/does-not-exist')
        ->assertNotFound()
        ->assertHeader('Content-Type', 'application/json')
        ->assertJsonPath('code', 'not_found')
        ->assertJsonPath('message', 'The requested resource was not found.');
});

it('allows credentialed requests from the configured frontend origin', function (): void {
    $response = $this->withHeaders([
        'Origin' => 'http://localhost:5173',
        'Access-Control-Request-Method' => 'POST',
    ])->options('/api/v1/anything');

    $response->assertHeader('Access-Control-Allow-Origin', 'http://localhost:5173');
    $response->assertHeader('Access-Control-Allow-Credentials', 'true');
});
