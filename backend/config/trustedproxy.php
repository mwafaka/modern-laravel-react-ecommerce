<?php

declare(strict_types=1);

$proxies = env('TRUSTED_PROXIES');

return [

    /*
    |--------------------------------------------------------------------------
    | Trusted Proxies
    |--------------------------------------------------------------------------
    |
    | Comma-separated proxy IP addresses, or "*" to trust all proxies, whose
    | X-Forwarded-* headers should be honored by Laravel's built-in
    | TrustProxies middleware. Leave unset when the app is reached directly.
    | The production Compose stack sets TRUSTED_PROXIES to "*" because PHP-FPM
    | is only reachable through the gateway on an internal network.
    |
    */

    'proxies' => is_string($proxies) && trim($proxies) !== '' ? trim($proxies) : null,

];
