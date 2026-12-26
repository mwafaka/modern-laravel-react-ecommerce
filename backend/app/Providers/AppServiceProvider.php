<?php

declare(strict_types=1);

namespace App\Providers;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Surface N+1 queries, silently discarded attributes, and missing
        // attributes during development and tests instead of hiding them.
        Model::shouldBeStrict(! $this->app->isProduction());

        Gate::define('access-admin', static fn (User $user): bool => $user->isAdmin());

        // Admin customer routes bind {user} only to customer-role accounts so
        // admin accounts are outside the resource's scope (404 not_found).
        Route::bind('user', static function (string $value): User {
            return User::query()
                ->where('role', UserRole::Customer->value)
                ->findOrFail($value);
        });

        // General API budget: 120 requests per minute per user, or per IP for
        // guests. Login has its own failed-attempt limiter and registration
        // has a dedicated middleware limiter.
        RateLimiter::for('api', static function (Request $request): Limit {
            $user = $request->user();
            $key = $user instanceof User ? 'user:'.$user->id : 'ip:'.$request->ip();

            return Limit::perMinute(120)->by($key);
        });

        RateLimiter::for('register', static fn (Request $request): Limit => Limit::perMinute(5)->by('ip:'.$request->ip()));

        RateLimiter::for('checkout', static function (Request $request): Limit {
            $user = $request->user();
            $key = $user instanceof User ? 'user:'.$user->id : 'ip:'.$request->ip();

            return Limit::perMinute(10)->by($key);
        });
    }
}
