<?php

declare(strict_types=1);

namespace App\Services\Auth;

use App\Enums\UserRole;
use App\Exceptions\AccountDisabledException;
use App\Models\User;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class AuthService
{
    public function __construct(private readonly LoginRateLimiter $limiter) {}

    /**
     * Register a customer account and sign it in.
     *
     * Role and active status are always assigned here; they are never read
     * from request input.
     */
    public function register(string $name, string $email, string $password, Request $request): User
    {
        $user = new User;
        $user->name = trim($name);
        $user->email = $email;
        $user->password = $password;
        $user->role = UserRole::Customer;
        $user->is_active = true;
        $user->save();

        $this->loginUser($user, $request);

        return $user;
    }

    /**
     * Verify credentials and sign the user in.
     *
     * @throws ValidationException When the credentials do not match.
     * @throws AccountDisabledException When the account has been deactivated.
     * @throws ThrottleRequestsException When too many attempts failed recently.
     */
    public function login(string $email, string $password, Request $request): User
    {
        $email = Str::lower(trim($email));
        $ip = (string) $request->ip();

        $this->limiter->ensureIsNotRateLimited($email, $ip);

        $user = User::query()->where('email', $email)->first();

        if (! $user instanceof User || ! Hash::check($password, $user->password)) {
            $this->limiter->hit($email, $ip);

            throw ValidationException::withMessages([
                'email' => [__('auth.failed')],
            ]);
        }

        if (! $user->is_active) {
            throw new AccountDisabledException;
        }

        $this->limiter->clear($email, $ip);
        $this->loginUser($user, $request);

        return $user;
    }

    /**
     * Sign the user out and invalidate the session and CSRF token.
     */
    public function logout(Request $request): void
    {
        Auth::guard('web')->logout();

        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }
    }

    private function loginUser(User $user, Request $request): void
    {
        Auth::guard('web')->login($user);

        if ($request->hasSession()) {
            $request->session()->regenerate();
        }
    }
}
