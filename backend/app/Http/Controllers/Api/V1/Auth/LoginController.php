<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Resources\UserResource;
use App\Services\Auth\AuthService;
use Illuminate\Http\JsonResponse;

final class LoginController extends Controller
{
    public function __invoke(LoginRequest $request, AuthService $auth): JsonResponse
    {
        $user = $auth->login(
            email: $request->string('email')->toString(),
            password: $request->string('password')->toString(),
            request: $request,
        );

        return (new UserResource($user))->response()->setStatusCode(200);
    }
}
