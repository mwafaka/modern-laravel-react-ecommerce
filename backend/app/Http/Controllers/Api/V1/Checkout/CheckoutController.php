<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Checkout;

use App\Http\Controllers\Controller;
use App\Http\Requests\Checkout\CheckoutRequest;
use App\Http\Resources\OrderDetailResource;
use App\Services\Checkout\CheckoutService;
use Illuminate\Http\JsonResponse;

final class CheckoutController extends Controller
{
    public function __invoke(CheckoutRequest $request, CheckoutService $service): JsonResponse
    {
        $user = $this->authenticatedUser($request);
        $order = $service->placeOrder($user, $request->validated());

        return (new OrderDetailResource($order))->response()->setStatusCode(201);
    }
}
