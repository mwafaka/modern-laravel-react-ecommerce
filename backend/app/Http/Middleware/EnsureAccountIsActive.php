<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Exceptions\AccountDisabledException;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Rejects deactivated accounts even when they still hold a valid session.
 */
class EnsureAccountIsActive
{
    /**
     * @param  Closure(Request): Response  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user instanceof User && ! $user->is_active) {
            throw new AccountDisabledException;
        }

        return $next($request);
    }
}
