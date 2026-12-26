<?php

declare(strict_types=1);

namespace App\Services\Auth;

use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

/**
 * Counts only failed login attempts, keyed by lowercase email + IP address.
 */
final class LoginRateLimiter
{
    public const int MAX_ATTEMPTS = 5;

    public const int DECAY_SECONDS = 60;

    public function ensureIsNotRateLimited(string $email, string $ip): void
    {
        $key = $this->key($email, $ip);

        if (! RateLimiter::tooManyAttempts($key, self::MAX_ATTEMPTS)) {
            return;
        }

        $seconds = RateLimiter::availableIn($key);

        throw new ThrottleRequestsException(
            message: "Too many login attempts. Please try again in {$seconds} seconds.",
            headers: [
                'Retry-After' => (string) $seconds,
                'X-RateLimit-Limit' => (string) self::MAX_ATTEMPTS,
                'X-RateLimit-Remaining' => '0',
            ],
        );
    }

    public function hit(string $email, string $ip): void
    {
        RateLimiter::hit($this->key($email, $ip), self::DECAY_SECONDS);
    }

    public function clear(string $email, string $ip): void
    {
        RateLimiter::clear($this->key($email, $ip));
    }

    public function key(string $email, string $ip): string
    {
        return 'login:'.Str::lower($email).'|'.$ip;
    }
}
